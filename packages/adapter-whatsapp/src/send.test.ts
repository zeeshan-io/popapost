import { describe, expect, it, vi } from "vitest";
import { WahaClient } from "./client";
import { InvalidWahaResponseError, sendImage } from "./send";

function createClient(fetchImplementation: typeof fetch) {
  return new WahaClient({
    baseUrl: "http://waha.test",
    apiKey: "test-key",
    session: "test-session",
    fetchImplementation,
  });
}

describe("sendImage", () => {
  it("returns a trimmed provider message ID from a valid GOWS response", async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: " provider-message-id " }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const result = await sendImage(createClient(fetchImplementation), {
      chatId: "group-id",
      imageBase64: "jpeg-data",
      caption: "Scheduled update",
    });

    expect(result.messageId).toBe("provider-message-id");
    expect(fetchImplementation).toHaveBeenCalledOnce();
  });

  it.each([{ id: "" }, { id: "   " }, {}, { id: 123 }])(
    "rejects a malformed provider response %#",
    async (responseBody) => {
      const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify(responseBody), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

      await expect(
        sendImage(createClient(fetchImplementation), {
          chatId: "group-id",
          imageBase64: "jpeg-data",
          caption: "Scheduled update",
        })
      ).rejects.toBeInstanceOf(InvalidWahaResponseError);
    }
  );

  it("passes a bounded abort signal to the WAHA request", async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockImplementation(
      async (_input, init) => {
        expect(init?.signal).toBeInstanceOf(AbortSignal);
        return new Response(JSON.stringify({ id: "message-id" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
    );
    const client = new WahaClient({
      baseUrl: "http://waha.test",
      apiKey: "test-key",
      requestTimeoutMs: 50,
      fetchImplementation,
    });

    await expect(
      sendImage(client, {
        chatId: "group-id",
        imageBase64: "jpeg-data",
        caption: "Scheduled update",
      })
    ).resolves.toEqual(expect.objectContaining({ messageId: "message-id" }));
  });
});