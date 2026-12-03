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
    hold: vi.fn().mockResolvedValue(true),
    recordSubmitted: vi.fn().mockResolvedValue(true),
    recordFailure: vi.fn().mockResolvedValue(true),
  };
}

describe("dispatchDeliveries", () => {
  it("accepts native PNG posters through the same fenced dispatch pipeline",async()=>{
    const deliveries=createStore();
    const png=Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6WQAAAAASUVORK5CYII=","base64"));
    const whatsapp={verify:vi.fn().mockResolvedValue("ready"),sendImage:vi.fn().mockResolvedValue({messageId:"synthetic-png"})};
    const result=await dispatchDeliveries({deliveries,media:{download:vi.fn().mockResolvedValue(png)},whatsapp});
    expect(result.submitted).toBe(1);expect(deliveries.beginDispatch).toHaveBeenCalledOnce();expect(whatsapp.sendImage).toHaveBeenCalledWith(expect.objectContaining({imageBytes:png}));
  });

  it("sends text through the same readiness and dispatch fences without downloading media",async()=>{
    const deliveries=createStore();deliveries.claim=vi.fn().mockResolvedValue([{...delivery,messageKind:"text",imagePath:""}]);
    const media={download:vi.fn()},events:string[]=[];
    deliveries.beginDispatch=vi.fn().mockImplementation(async()=>{events.push("dispatch-gate");return true;});
    const whatsapp={verify:vi.fn().mockImplementation(async()=>{events.push("verify");return "ready";}),sendImage:vi.fn(),sendText:vi.fn().mockImplementation(async()=>{events.push("send-text");return {messageId:"synthetic-text"};})};
    const result=await dispatchDeliveries({deliveries,media,whatsapp});
    expect(result.submitted).toBe(1);expect(media.download).not.toHaveBeenCalled();expect(whatsapp.sendImage).not.toHaveBeenCalled();expect(events).toEqual(["verify","dispatch-gate","send-text"]);
  });
  it("holds a text message when its group permission is unavailable",async()=>{
    const deliveries=createStore();deliveries.claim=vi.fn().mockResolvedValue([{...delivery,messageKind:"text",imagePath:""}]);
    const whatsapp={verify:vi.fn().mockResolvedValue("destination_unverified"),sendImage:vi.fn(),sendText:vi.fn()};
    const result=await dispatchDeliveries({deliveries,media:{download:vi.fn()},whatsapp});
    expect(result.held).toBe(1);expect(whatsapp.sendText).not.toHaveBeenCalled();expect(deliveries.beginDispatch).not.toHaveBeenCalled();
  });
  it("holds a disconnected sender before dispatch and never tries another number",async()=>{
    const deliveries=createStore();
    const whatsapp={verify:vi.fn().mockResolvedValue("connection_unavailable"),sendImage:vi.fn()};
    const result=await dispatchDeliveries({deliveries,media:{download:vi.fn().mockResolvedValue(jpeg)},whatsapp});
    expect(result.held).toBe(1);
    expect(deliveries.hold).toHaveBeenCalledWith(delivery.deliveryId,delivery.claimToken,"connection_unavailable");
    expect(deliveries.beginDispatch).not.toHaveBeenCalled();expect(whatsapp.sendImage).not.toHaveBeenCalled();
  });
  it("holds a failed destination check without making a provider send",async()=>{
    const deliveries=createStore();const whatsapp={verify:vi.fn().mockResolvedValue("destination_unavailable"),sendImage:vi.fn()};
    await dispatchDeliveries({deliveries,media:{download:vi.fn().mockResolvedValue(jpeg)},whatsapp});
    expect(deliveries.hold).toHaveBeenCalledWith(delivery.deliveryId,delivery.claimToken,"destination_unavailable");
    expect(whatsapp.sendImage).not.toHaveBeenCalled();
  });
  it("holds a retired sender when the final database gate rejects dispatch",async()=>{
    const deliveries=createStore();deliveries.beginDispatch=vi.fn().mockResolvedValue(false);
    const whatsapp={verify:vi.fn().mockResolvedValue("ready"),sendImage:vi.fn()};
    const result=await dispatchDeliveries({deliveries,media:{download:vi.fn().mockResolvedValue(jpeg)},whatsapp});
    expect(result.held).toBe(1);expect(whatsapp.sendImage).not.toHaveBeenCalled();
    expect(deliveries.hold).toHaveBeenCalledWith(delivery.deliveryId,delivery.claimToken,"sender_changed");
  });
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
      verify: vi.fn().mockResolvedValue("ready"), sendImage: vi.fn().mockImplementation(async () => {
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
      held: 0,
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
    const whatsapp = { verify: vi.fn().mockResolvedValue("ready"), sendImage: vi.fn() };

    const result = await dispatchDeliveries({
      deliveries,
      media: { download: vi.fn().mockRejectedValue(new Error("private")) },
      whatsapp,
    });

    expect(result).toEqual({
      reconciledRetry: 0,
      reconciledAmbiguous: 0,
      claimed: 1,
      held: 0,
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
    const whatsapp = { verify: vi.fn().mockResolvedValue("ready"), sendImage: vi.fn() };

    const result = await dispatchDeliveries({
      deliveries,
      media: { download: vi.fn().mockResolvedValue(new Uint8Array([1, 2])) },
      whatsapp,
    });

    expect(result).toEqual({
      reconciledRetry: 0,
      reconciledAmbiguous: 0,
      claimed: 1,
      held: 0,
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
        verify: vi.fn().mockResolvedValue("ready"), sendImage: vi.fn().mockRejectedValue(new Error("provider details")),
      },
    });

    expect(result).toEqual({
      reconciledRetry: 0,
      reconciledAmbiguous: 0,
      claimed: 1,
      held: 0,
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
    const whatsapp = { verify: vi.fn().mockResolvedValue("ready"), sendImage: vi.fn() };

    const result = await dispatchDeliveries({
      deliveries,
      media: { download: vi.fn().mockResolvedValue(jpeg) },
      whatsapp,
    });

    expect(result).toEqual({
      reconciledRetry: 0,
      reconciledAmbiguous: 0,
      claimed: 1,
      held: 0,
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
        whatsapp: { verify: vi.fn().mockResolvedValue("ready"), sendImage: vi.fn() },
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
      whatsapp: { verify: vi.fn().mockResolvedValue("ready"), sendImage: vi.fn() },
    });

    expect(events).toEqual(["reconcile", "claim"]);
    expect(result).toEqual({
      reconciledRetry: 1,
      reconciledAmbiguous: 2,
      claimed: 0,
      held: 0,
      deferred: 0,
      submitted: 0,
      failed: 0,
    });
  });
});
