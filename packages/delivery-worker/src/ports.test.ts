import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  WorkerPortError,
  createSupabaseDeliveryStore,
  createSupabasePrivateMediaStore,
  createWahaSender,
} from "./ports";

function asClient(value: unknown): SupabaseClient {
  return value as SupabaseClient;
}

describe("Supabase delivery store", () => {
  it("maps aggregate expired-claim reconciliation counts", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ retry_scheduled_count: 2, ambiguous_failed_count: 1 }],
      error: null,
    });
    const store = createSupabaseDeliveryStore(asClient({ rpc }), {
      workerId: "test-worker",
    });

    await expect(store.reconcileExpiredClaims()).resolves.toEqual({
      retryScheduled: 2,
      ambiguousFailed: 1,
    });
  });

  it("maps the claim and busy-slot RPC contracts", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: [
          {
            claimed_delivery_id: "delivery-id",
            claimed_org_id: "organization-id",
            claimed_token: "claim-token",
            claimed_until: "2026-07-28T12:30:00Z",
            provider_session_ref: "default",
            provider_destination: "destination-id",
            post_caption: "Scheduled update",
            post_image_path: "org/post/image.jpg",
            post_message_kind: "image",
            attempt_count: 1,
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{ reserved: false, retry_at: "2026-07-28T12:30:00Z" }],
        error: null,
      });
    const store = createSupabaseDeliveryStore(asClient({ rpc }), {
      workerId: "test-worker",
    });

    const claimed = await store.claim(1);
    const reservation = await store.reserveSendSlot(
      claimed[0].deliveryId,
      claimed[0].claimToken
    );

    expect(claimed).toEqual([
      {
        deliveryId: "delivery-id",
        orgId: "organization-id",
        claimToken: "claim-token",
        claimExpiresAt: "2026-07-28T12:30:00Z",
        providerSessionRef: "default",
        providerDestination: "destination-id",
        caption: "Scheduled update",
        imagePath: "org/post/image.jpg",
        messageKind:"image",
        attemptCount: 1,
      },
    ]);
    expect(reservation).toEqual({
      reserved: false,
      retryAt: "2026-07-28T12:30:00Z",
    });
  });

  it("maps RPC errors to stable worker codes", async () => {
    const store = createSupabaseDeliveryStore(
      asClient({ rpc: vi.fn().mockResolvedValue({ data: null, error: {} }) }),
      { workerId: "test-worker" }
    );

    await expect(store.claim(1)).rejects.toEqual(
      expect.objectContaining<Partial<WorkerPortError>>({ code: "claim_failed" })
    );
  });
});

describe("Supabase private media store", () => {
  it("downloads private media bytes from the fixed bucket", async () => {
    const download = vi.fn().mockResolvedValue({
      data: new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])]),
      error: null,
    });
    const from = vi.fn().mockReturnValue({ download });
    const store = createSupabasePrivateMediaStore(
      asClient({ storage: { from } })
    );

    await expect(
      store.download("org", "org/post/image.jpg")
    ).resolves.toEqual(
      new Uint8Array([0xff, 0xd8, 0xff, 0xd9])
    );
    expect(from).toHaveBeenCalledWith("post-media");
  });

  it("rejects a private media path outside the claimed organization", async () => {
    const from = vi.fn();
    const store = createSupabasePrivateMediaStore(
      asClient({ storage: { from } })
    );

    await expect(
      store.download("organization-a", "organization-b/post/image.jpg")
    ).rejects.toEqual(
      expect.objectContaining<Partial<WorkerPortError>>({
        code: "invalid_media_path",
      })
    );
    expect(from).not.toHaveBeenCalled();
  });
});

describe("WAHA sender", () => {
  it("sends image bytes through the adapter contract", async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: "message-id" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    const sender = createWahaSender({
      baseUrl: "http://waha.test",
      apiKey: "test-key",
      fetchImplementation,
    });

    await expect(
      sender.sendImage({
        sessionRef: "default",
        destination: "destination-id",
        caption: "Scheduled update",
        imageBytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
      })
    ).resolves.toEqual({ messageId: "message-id" });

    const request = fetchImplementation.mock.calls[0];
    const body = JSON.parse(String(request[1]?.body));
    expect(body).toMatchObject({
      session: "default",
      chatId: "destination-id",
      caption: "Scheduled update",
      file: { data: "/9j/2Q==", mimetype: "image/jpeg" },
    });
  });
});
describe("PNG adapter contract",()=>{
 it("preserves PNG MIME and filename rather than labeling the bytes JPEG",async()=>{
  const fetchImplementation=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({id:"synthetic-png"}),{status:200}));
  const sender=createWahaSender({baseUrl:"http://waha.test",apiKey:"test-key",fetchImplementation});
  const bytes=Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6WQAAAAASUVORK5CYII=","base64"));
  await sender.sendImage({sessionRef:"synthetic-session",destination:"synthetic-group",caption:"PNG preview",imageBytes:bytes});
  const body=JSON.parse(String(fetchImplementation.mock.calls[0][1]?.body));
  expect(body.file).toMatchObject({mimetype:"image/png",filename:"image.png",data:Buffer.from(bytes).toString("base64")});
 });
});
