import {
  POST_IMAGE_MAX_BYTES,
  POST_CAPTION_MAX_LENGTH,
  detectPostImageMimeType,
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
  messageKind?: "image" | "text";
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
  hold(deliveryId: string, claimToken: string, reason: string): Promise<boolean>;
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
  sendText?(input:{sessionRef:string;destination:string;text:string}):Promise<{messageId:string}>;
  verify(input: { sessionRef: string; destination: string }): Promise<"ready" | "connection_unavailable" | "destination_unavailable" | "destination_unverified">;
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
  held: number;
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
    held: 0,
    deferred: 0,
    submitted: 0,
    failed: 0,
  };

  for (const delivery of claimed) {
    const textOnly=delivery.messageKind==="text";
    let imageBytes: Uint8Array=new Uint8Array();

    if(textOnly&&(!dependencies.whatsapp.sendText||!delivery.caption.trim()||delivery.caption.length>POST_CAPTION_MAX_LENGTH)){
      await recordFailure(dependencies.deliveries,delivery,"terminal_pre_submit","invalid_text_payload");summary.failed+=1;continue;
    }

    if(!textOnly)try {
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
      !textOnly && (imageBytes.byteLength === 0 ||
      imageBytes.byteLength > POST_IMAGE_MAX_BYTES ||
      !detectPostImageMimeType(imageBytes))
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

    let readiness: Awaited<ReturnType<WhatsAppSender["verify"]>>;
    try { readiness = await dependencies.whatsapp.verify({ sessionRef: delivery.providerSessionRef, destination: delivery.providerDestination }); }
    catch { readiness = "connection_unavailable"; }
    if (readiness !== "ready") {
      if (!await dependencies.deliveries.hold(delivery.deliveryId, delivery.claimToken, readiness)) throw new WorkerOutcomeError("claim_lost_while_holding");
      summary.held += 1;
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
      if (await dependencies.deliveries.hold(delivery.deliveryId, delivery.claimToken, "sender_changed")) {
        summary.held += 1;
        continue;
      }
      throw new WorkerOutcomeError("claim_lost_before_dispatch");
    }

    try {
      const result = textOnly?await dependencies.whatsapp.sendText!({sessionRef:delivery.providerSessionRef,destination:delivery.providerDestination,text:delivery.caption}):await dependencies.whatsapp.sendImage({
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
