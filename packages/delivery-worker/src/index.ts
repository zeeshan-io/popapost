import {
  POST_IMAGE_MAX_BYTES,
  hasJpegSignature,
  type DeliveryFailureClass,
} from "@popapost/core";

export interface ClaimedDelivery {
  deliveryId: string;
  orgId: string;
  claimToken: string;
  claimExpiresAt: string;
  providerSessionRef: string;
  providerDestination: string;
  caption: string;
  imagePath: string;
  attemptCount: number;
}

export interface DeliveryStore {
  reconcileExpiredClaims(): Promise<{
    retryScheduled: number;
    ambiguousFailed: number;
  }>;
  claim(batchSize: number): Promise<ClaimedDelivery[]>;
  reserveSendSlot(
    deliveryId: string,
    claimToken: string
  ): Promise<{ reserved: true } | { reserved: false; retryAt: string }>;
  deferClaim(
    deliveryId: string,
    claimToken: string,
    retryAt: string
  ): Promise<boolean>;
  beginDispatch(deliveryId: string, claimToken: string): Promise<boolean>;
  recordSubmitted(
    deliveryId: string,
    claimToken: string,
    messageId: string
  ): Promise<boolean>;
  recordFailure(
    deliveryId: string,
    claimToken: string,
    failureClass: DeliveryFailureClass,
    errorCode: string
  ): Promise<boolean>;
}

export interface PrivateMediaStore {
  download(orgId: string, path: string): Promise<Uint8Array>;
}

export interface WhatsAppSender {
  sendImage(input: {
    sessionRef: string;
    destination: string;
    caption: string;
    imageBytes: Uint8Array;
  }): Promise<{ messageId: string }>;
}

export interface DeliveryWorkerDependencies {
  deliveries: DeliveryStore;
  media: PrivateMediaStore;
  whatsapp: WhatsAppSender;
}

export interface DeliveryWorkerSummary {
  reconciledRetry: number;
  reconciledAmbiguous: number;
  claimed: number;
  deferred: number;
  submitted: number;
  failed: number;
}

class WorkerOutcomeError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export async function dispatchDeliveries(
  dependencies: DeliveryWorkerDependencies,
  batchSize = 10
): Promise<DeliveryWorkerSummary> {
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 25) {
    throw new Error("batch size must be between 1 and 25");
  }

  const reconciled = await dependencies.deliveries.reconcileExpiredClaims();
  const claimed = await dependencies.deliveries.claim(batchSize);
  const summary: DeliveryWorkerSummary = {
    reconciledRetry: reconciled.retryScheduled,
    reconciledAmbiguous: reconciled.ambiguousFailed,
    claimed: claimed.length,
    deferred: 0,
    submitted: 0,
    failed: 0,
  };

  for (const delivery of claimed) {
    let imageBytes: Uint8Array;

    try {
      imageBytes = await dependencies.media.download(
        delivery.orgId,
        delivery.imagePath
      );
    } catch {
      await recordFailure(
        dependencies.deliveries,
        delivery,
        "retryable_pre_submit",
        "media_download_failed"
      );
      summary.failed += 1;
      continue;
    }

    if (
      imageBytes.byteLength === 0 ||
      imageBytes.byteLength > POST_IMAGE_MAX_BYTES ||
      !hasJpegSignature(imageBytes)
    ) {
      await recordFailure(
        dependencies.deliveries,
        delivery,
        "terminal_pre_submit",
        "invalid_media"
      );
      summary.failed += 1;
      continue;
    }

    const reservation = await dependencies.deliveries.reserveSendSlot(
      delivery.deliveryId,
      delivery.claimToken
    );

    if (!reservation.reserved) {
      const deferred = await dependencies.deliveries.deferClaim(
        delivery.deliveryId,
        delivery.claimToken,
        reservation.retryAt
      );

      if (!deferred) {
        throw new WorkerOutcomeError("claim_lost_while_deferring");
      }

      summary.deferred += 1;
      continue;
    }

    const dispatchStarted = await dependencies.deliveries.beginDispatch(
      delivery.deliveryId,
      delivery.claimToken
    );

    if (!dispatchStarted) {
      throw new WorkerOutcomeError("claim_lost_before_dispatch");
    }

    try {
      const result = await dependencies.whatsapp.sendImage({
        sessionRef: delivery.providerSessionRef,
        destination: delivery.providerDestination,
        caption: delivery.caption,
        imageBytes,
      });

      if (!result.messageId.trim()) {
        throw new WorkerOutcomeError("invalid_provider_response");
      }

      const submitted = await dependencies.deliveries.recordSubmitted(
        delivery.deliveryId,
        delivery.claimToken,
        result.messageId
      );

      if (!submitted) {
        throw new WorkerOutcomeError("claim_lost_after_dispatch");
      }

      summary.submitted += 1;
    } catch (error) {
      const errorCode = getPostDispatchErrorCode(error);

      await recordFailure(
        dependencies.deliveries,
        delivery,
        "ambiguous_post_dispatch",
        errorCode
      );
      summary.failed += 1;
    }
  }

  return summary;
}

function getPostDispatchErrorCode(error: unknown): string {
  if (error instanceof WorkerOutcomeError) return error.code;

  if (
    error instanceof Error &&
    "code" in error &&
    error.code === "invalid_waha_response"
  ) {
    return "invalid_waha_response";
  }

  return "provider_outcome_unknown";
}

async function recordFailure(
  store: DeliveryStore,
  delivery: ClaimedDelivery,
  failureClass: DeliveryFailureClass,
  errorCode: string
) {
  const recorded = await store.recordFailure(
    delivery.deliveryId,
    delivery.claimToken,
    failureClass,
    errorCode
  );

  if (!recorded) {
    throw new WorkerOutcomeError("claim_lost_while_recording_outcome");
  }
}

export {
  WorkerPortError,
  createSupabaseDeliveryStore,
  createSupabasePrivateMediaStore,
  createWahaSender,
} from "./ports";