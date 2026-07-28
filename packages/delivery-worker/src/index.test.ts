import { describe, expect, it, vi } from "vitest";
import {
  dispatchDeliveries,
  type ClaimedDelivery,
  type DeliveryStore,
} from "./index";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0x00, 0xff, 0xd9]);
const delivery: ClaimedDelivery = {
  deliveryId: "delivery-id",
  orgId: "organization-id",
  claimToken: "claim-token",
  claimExpiresAt: "2026-07-28T12:30:00.000Z",
  providerSessionRef: "default",
  providerDestination: "provider-destination",
  caption: "Scheduled update",
  imagePath: "private/image.jpg",
  attemptCount: 1,
};

function createStore(): DeliveryStore {
  return {
    reconcileExpiredClaims: vi.fn().mockResolvedValue({
      retryScheduled: 0,
      ambiguousFailed: 0,
    }),
    claim: vi.fn().mockResolvedValue([delivery]),
    reserveSendSlot: vi.fn().mockResolvedValue({ reserved: true }),
    deferClaim: vi.fn().mockResolvedValue(true),
    beginDispatch: vi.fn().mockResolvedValue(true),
    recordSubmitted: vi.fn().mockResolvedValue(true),
    recordFailure: vi.fn().mockResolvedValue(true),
  };
}

describe("dispatchDeliveries", () => {
  it("submits one valid claimed delivery", async () => {
    const deliveries = createStore();
    const events: string[] = [];
    deliveries.reserveSendSlot = vi.fn().mockImplementation(async () => {
      events.push("reserve");
      return { reserved: true } as const;
    });
    deliveries.beginDispatch = vi.fn().mockImplementation(async () => {
      events.push("begin");
      return true;
    });
    const whatsapp = {
      sendImage: vi.fn().mockImplementation(async () => {
        events.push("send");
        return { messageId: "message-id" };
      }),
    };

    const result = await dispatchDeliveries({
      deliveries,
      media: { download: vi.fn().mockResolvedValue(jpeg) },
      whatsapp,
    });

    expect(result).toEqual({
      reconciledRetry: 0,
      reconciledAmbiguous: 0,
      claimed: 1,
      deferred: 0,
      submitted: 1,
      failed: 0,
    });
    expect(events).toEqual(["reserve", "begin", "send"]);
    expect(deliveries.recordSubmitted).toHaveBeenCalledWith(
      delivery.deliveryId,
      delivery.claimToken,
      "message-id"
    );
    expect(deliveries.recordFailure).not.toHaveBeenCalled();
  });

  it("records a media download error as retryable before dispatch", async () => {
    const deliveries = createStore();
    const whatsapp = { sendImage: vi.fn() };

    const result = await dispatchDeliveries({
      deliveries,
      media: { download: vi.fn().mockRejectedValue(new Error("private")) },
      whatsapp,
    });

    expect(result).toEqual({
      reconciledRetry: 0,
      reconciledAmbiguous: 0,
      claimed: 1,
      deferred: 0,
      submitted: 0,
      failed: 1,
    });
    expect(deliveries.recordFailure).toHaveBeenCalledWith(
      delivery.deliveryId,
      delivery.claimToken,
      "retryable_pre_submit",
      "media_download_failed"
    );
    expect(deliveries.beginDispatch).not.toHaveBeenCalled();
    expect(whatsapp.sendImage).not.toHaveBeenCalled();
  });

  it("records invalid JPEG bytes as terminal before dispatch", async () => {
    const deliveries = createStore();
    const whatsapp = { sendImage: vi.fn() };

    const result = await dispatchDeliveries({
      deliveries,
      media: { download: vi.fn().mockResolvedValue(new Uint8Array([1, 2])) },
      whatsapp,
    });

    expect(result).toEqual({
      reconciledRetry: 0,
      reconciledAmbiguous: 0,
      claimed: 1,
      deferred: 0,
      submitted: 0,
      failed: 1,
    });
    expect(deliveries.recordFailure).toHaveBeenCalledWith(
      delivery.deliveryId,
      delivery.claimToken,
      "terminal_pre_submit",
      "invalid_media"
    );
    expect(deliveries.beginDispatch).not.toHaveBeenCalled();
  });

  it("records a provider error after dispatch as ambiguous", async () => {
    const deliveries = createStore();

    const result = await dispatchDeliveries({
      deliveries,
      media: { download: vi.fn().mockResolvedValue(jpeg) },
      whatsapp: {
        sendImage: vi.fn().mockRejectedValue(new Error("provider details")),
      },
    });

    expect(result).toEqual({
      reconciledRetry: 0,
      reconciledAmbiguous: 0,
      claimed: 1,
      deferred: 0,
      submitted: 0,
      failed: 1,
    });
    expect(deliveries.recordFailure).toHaveBeenCalledWith(
      delivery.deliveryId,
      delivery.claimToken,
      "ambiguous_post_dispatch",
      "provider_outcome_unknown"
    );
  });

  it("defers a valid delivery when the shared session is busy", async () => {
    const deliveries = createStore();
    deliveries.reserveSendSlot = vi.fn().mockResolvedValue({
      reserved: false,
      retryAt: "2026-07-28T12:30:00.000Z",
    });
    const whatsapp = { sendImage: vi.fn() };

    const result = await dispatchDeliveries({
      deliveries,
      media: { download: vi.fn().mockResolvedValue(jpeg) },
      whatsapp,
    });

    expect(result).toEqual({
      reconciledRetry: 0,
      reconciledAmbiguous: 0,
      claimed: 1,
      deferred: 1,
      submitted: 0,
      failed: 0,
    });
    expect(deliveries.deferClaim).toHaveBeenCalledWith(
      delivery.deliveryId,
      delivery.claimToken,
      "2026-07-28T12:30:00.000Z"
    );
    expect(deliveries.beginDispatch).not.toHaveBeenCalled();
    expect(whatsapp.sendImage).not.toHaveBeenCalled();
  });

  it("fails the invocation when a fenced outcome cannot be recorded", async () => {
    const deliveries = createStore();
    deliveries.recordFailure = vi.fn().mockResolvedValue(false);

    await expect(
      dispatchDeliveries({
        deliveries,
        media: { download: vi.fn().mockRejectedValue(new Error("private")) },
        whatsapp: { sendImage: vi.fn() },
      })
    ).rejects.toThrow("claim_lost_while_recording_outcome");
  });

  it("reconciles expired claims before claiming new work", async () => {
    const deliveries = createStore();
    const events: string[] = [];
    deliveries.reconcileExpiredClaims = vi.fn().mockImplementation(async () => {
      events.push("reconcile");
      return { retryScheduled: 1, ambiguousFailed: 2 };
    });
    deliveries.claim = vi.fn().mockImplementation(async () => {
      events.push("claim");
      return [];
    });

    const result = await dispatchDeliveries({
      deliveries,
      media: { download: vi.fn() },
      whatsapp: { sendImage: vi.fn() },
    });

    expect(events).toEqual(["reconcile", "claim"]);
    expect(result).toEqual({
      reconciledRetry: 1,
      reconciledAmbiguous: 2,
      claimed: 0,
      deferred: 0,
      submitted: 0,
      failed: 0,
    });
  });
});