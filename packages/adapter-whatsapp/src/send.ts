import { WahaClient } from "./client";

export interface SendImagePayload {
  chatId: string;
  imageBase64: string;
  caption: string;
  filename?: string;
  mimeType?: "image/jpeg" | "image/png";
}

export interface SendImageResult {
  messageId: string;
  timestamp: string;
}

export class InvalidWahaResponseError extends Error {
  readonly code = "invalid_waha_response";

  constructor() {
    super("WAHA returned an invalid send response");
    this.name = "InvalidWahaResponseError";
  }
}

export async function sendText(client:WahaClient,payload:{chatId:string;text:string}):Promise<SendImageResult> {
  const response=await client.request<{id?:unknown}>("POST","/api/sendText",{
    session:client.sessionName,chatId:payload.chatId,text:payload.text,linkPreview:false,
  });
  const messageId=typeof response?.id==="string"?response.id.trim():"";
  if(!messageId)throw new InvalidWahaResponseError();
  return {messageId,timestamp:new Date().toISOString()};
}

/**
 * Send a JPEG or PNG image with caption to a WhatsApp group.
 * Returns the provider message ID for delivery tracking.
 */
export async function sendImage(
  client: WahaClient,
  payload: SendImagePayload
): Promise<SendImageResult> {
  const body = {
    session: client.sessionName,
    chatId: payload.chatId,
    file: {
      mimetype: payload.mimeType ?? "image/jpeg",
      filename: payload.filename ?? (payload.mimeType === "image/png" ? "image.png" : "image.jpg"),
      data: payload.imageBase64,
    },
    caption: payload.caption,
  };

  const response = await client.request<{ id: string }>("POST", "/api/sendImage", body);

  const messageId = typeof response.id === "string" ? response.id.trim() : "";

  if (!messageId) {
    throw new InvalidWahaResponseError();
  }

  return {
    messageId,
    timestamp: new Date().toISOString(),
  };
}
