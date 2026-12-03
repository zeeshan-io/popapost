import { WahaClient, sendImage, sendText, getSessionState, checkGroupAccess } from "@popapost/adapter-whatsapp";
import {detectPostImageMimeType, type DeliveryFailureClass} from "@popapost/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fromByteArray } from "base64-js";
import type {
  ClaimedDelivery,
  DeliveryStore,
  PrivateMediaStore,
  WhatsAppSender,
} from "./index";

interface ClaimedDeliveryRow {
  claimed_delivery_id: string;
  claimed_org_id: string;
  claimed_token: string;
  claimed_until: string;
  provider_session_ref: string;
  provider_destination: string;
  post_caption: string;
  post_image_path: string | null;
  post_message_kind: "image"|"text";
  attempt_count: number;
}

interface SendSlotRow {
  reserved: boolean;
  retry_at: string | null;
}

interface ReconciliationRow {
  retry_scheduled_count: number;
  ambiguous_failed_count: number;
}

export class WorkerPortError extends Error {
  constructor(readonly code: string, options?: { cause?: unknown }) {
    super(code);
    this.name = "WorkerPortError";
    this.cause = options?.cause;
  }
}

export function createSupabaseDeliveryStore(
  client: SupabaseClient,
  options: {
    workerId: string;
    leaseSeconds?: number;
    reservationSeconds?: number;
  }
): DeliveryStore {
  const leaseSeconds = options.leaseSeconds ?? 60;
  const reservationSeconds = options.reservationSeconds ?? 15;

  return {
    async reconcileExpiredClaims() {
      const { data, error } = await client.rpc(
        "reconcile_expired_delivery_claims"
      );

      if (error) {
        throw new WorkerPortError("claim_reconciliation_failed", {
          cause: error,
        });
      }

      const row = ((data ?? []) as ReconciliationRow[])[0];
      if (
        !row ||
        !Number.isInteger(row.retry_scheduled_count) ||
        !Number.isInteger(row.ambiguous_failed_count)
      ) {
        throw new WorkerPortError("invalid_claim_reconciliation_response");
      }

      return {
        retryScheduled: row.retry_scheduled_count,
        ambiguousFailed: row.ambiguous_failed_count,
      };
    },

    async claim(batchSize) {
      const { data, error } = await client.rpc(
        "claim_sender_deliveries",
        {
          target_worker_id: options.workerId,
          target_batch_size: batchSize,
          target_lease_seconds: leaseSeconds,
        }
      );

      if (error) {
        throw new WorkerPortError("claim_failed", { cause: error });
      }

      return ((data ?? []) as ClaimedDeliveryRow[]).map(mapClaimedDelivery);
    },

    async reserveSendSlot(deliveryId, claimToken) {
      const { data, error } = await client.rpc("reserve_waha_send_slot", {
        target_delivery_id: deliveryId,
        target_claim_token: claimToken,
        target_reservation_seconds: reservationSeconds,
      });

      if (error) {
        throw new WorkerPortError("send_slot_reservation_failed", {
          cause: error,
        });
      }

      const row = ((data ?? []) as SendSlotRow[])[0];
      if (!row) throw new WorkerPortError("invalid_send_slot_response");

      if (row.reserved) return { reserved: true };
      if (!row.retry_at) throw new WorkerPortError("invalid_send_slot_response");

      return { reserved: false, retryAt: row.retry_at };
    },

    deferClaim(deliveryId, claimToken, retryAt) {
      return invokeBooleanRpc(client, "defer_claimed_delivery", {
        target_delivery_id: deliveryId,
        target_claim_token: claimToken,
        target_retry_at: retryAt,
      });
    },

    hold(deliveryId, claimToken, reason) {
      return invokeBooleanRpc(client, "hold_claimed_whatsapp_delivery", {
        target_delivery_id: deliveryId, target_claim_token: claimToken, reason,
      });
    },
    beginDispatch(deliveryId, claimToken) {
      return invokeBooleanRpc(client, "begin_delivery_dispatch", {
        target_delivery_id: deliveryId,
        target_claim_token: claimToken,
      });
    },

    recordSubmitted(deliveryId, claimToken, messageId) {
      return invokeBooleanRpc(client, "record_delivery_submitted", {
        target_delivery_id: deliveryId,
        target_claim_token: claimToken,
        target_message_id: messageId,
      });
    },

    recordFailure(
      deliveryId,
      claimToken,
      failureClass: DeliveryFailureClass,
      errorCode
    ) {
      return invokeBooleanRpc(client, "record_delivery_failure", {
        target_delivery_id: deliveryId,
        target_claim_token: claimToken,
        target_failure_class: failureClass,
        target_error_code: errorCode,
      });
    },
  };
}

export function createSupabasePrivateMediaStore(
  client: SupabaseClient
): PrivateMediaStore {
  return {
    async download(orgId, path) {
      if (!path.startsWith(`${orgId}/`)) {
        throw new WorkerPortError("invalid_media_path");
      }

      const { data, error } = await client.storage.from("post-media").download(path);

      if (error || !data) {
        throw new WorkerPortError("media_download_failed", { cause: error });
      }

      return new Uint8Array(await data.arrayBuffer());
    },
  };
}

export function createWahaSender(config: {
  baseUrl: string;
  apiKey: string;
  requestTimeoutMs?: number;
  fetchImplementation?: typeof fetch;
}): WhatsAppSender {
  return {
    async sendText(input) {
      const result=await sendText(new WahaClient({...config,session:input.sessionRef}),{chatId:input.destination,text:input.text});
      return {messageId:result.messageId};
    },
    async verify(input) {
      const client = new WahaClient({ ...config, session: input.sessionRef });
      try { if (await getSessionState(client) !== "working") return "connection_unavailable"; }
      catch { return "connection_unavailable"; }
      const access = await checkGroupAccess(client, input.destination);
      return access === "allowed" ? "ready" : access === "denied" ? "destination_unavailable" : "destination_unverified";
    },
    async sendImage(input) {
      const mimeType=detectPostImageMimeType(input.imageBytes);
      if(!mimeType)throw new WorkerPortError("invalid_media");
      const client = new WahaClient({
        baseUrl: config.baseUrl,
        apiKey: config.apiKey,
        session: input.sessionRef,
        requestTimeoutMs: config.requestTimeoutMs,
        fetchImplementation: config.fetchImplementation,
      });
      const result = await sendImage(client, {
        chatId: input.destination,
        caption: input.caption,
        imageBase64: bytesToBase64(input.imageBytes),
        mimeType,
      });

      return { messageId: result.messageId };
    },
  };
}

/** Probe only due senders. No global/default session is ever used to route work. */
export async function refreshDueWhatsAppSenders(client: SupabaseClient, config: { baseUrl: string; apiKey: string; fetchImplementation?: typeof fetch }) {
  const { data, error } = await client.rpc("due_whatsapp_senders");
  if (error) throw new WorkerPortError("sender_probe_lookup_failed");
  await Promise.all(((data ?? []) as Array<{ id: string; session_ref: string; revision: number }>).map(async sender => {
    let state: Awaited<ReturnType<typeof getSessionState>>;
    try { state = await getSessionState(new WahaClient({ ...config, session: sender.session_ref, requestTimeoutMs: 10_000 })); }
    catch { state = "offline"; }
    const observation = await client.rpc("observe_whatsapp_sender", { target_id: sender.id, expected_revision: sender.revision, observed_state: state });
    if (observation.error) throw new WorkerPortError("sender_observation_failed");
  }));
}

function mapClaimedDelivery(row: ClaimedDeliveryRow): ClaimedDelivery {
  if (
    !row.claimed_delivery_id ||
    !row.claimed_org_id ||
    !row.claimed_token ||
    !row.claimed_until ||
    !row.provider_session_ref ||
    !row.provider_destination ||
    !row.post_caption ||
    !["image","text"].includes(row.post_message_kind) ||
    (row.post_message_kind==="image"&&!row.post_image_path) ||
    (row.post_message_kind==="text"&&row.post_image_path!==null) ||
    !Number.isInteger(row.attempt_count)
  ) {
    throw new WorkerPortError("invalid_claim_response");
  }

  return {
    deliveryId: row.claimed_delivery_id,
    orgId: row.claimed_org_id,
    claimToken: row.claimed_token,
    claimExpiresAt: row.claimed_until,
    providerSessionRef: row.provider_session_ref,
    providerDestination: row.provider_destination,
    caption: row.post_caption,
    imagePath: row.post_image_path??"",
    messageKind: row.post_message_kind,
    attemptCount: row.attempt_count,
  };
}

async function invokeBooleanRpc(
  client: SupabaseClient,
  functionName: string,
  args: Record<string, unknown>
): Promise<boolean> {
  const { data, error } = await client.rpc(functionName, args);

  if (error) {
    throw new WorkerPortError(`${functionName}_failed`, { cause: error });
  }
  if (typeof data !== "boolean") {
    throw new WorkerPortError(`invalid_${functionName}_response`);
  }

  return data;
}

function bytesToBase64(bytes: Uint8Array): string {
  return fromByteArray(bytes);
}
