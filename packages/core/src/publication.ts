export const POST_TITLE_MAX_LENGTH = 120;
export const POST_CAPTION_MAX_LENGTH = 4096;
export const POST_IMAGE_MAX_BYTES = 6 * 1024 * 1024;
export const POST_IMAGE_MIME_TYPE = "image/jpeg";

export interface PublicationMediaInput {
  mimeType: string;
  size: number;
}

export interface PublicationInput {
  title: string;
  caption: string;
  channelIds: string[];
  scheduledLocal: string;
  timezone: string;
  media: PublicationMediaInput;
}

export interface ValidatedPublication {
  title: string | null;
  caption: string;
  channelIds: string[];
  scheduledAt: string;
  scheduledLocal: string;
  timezone: string;
  media: PublicationMediaInput;
}

export type PublicationField =
  | "title"
  | "caption"
  | "channels"
  | "sender"
  | "schedule"
  | "image";

export type PublicationErrors = Partial<Record<PublicationField, string>>;

export type PublicationValidationResult =
  | { success: true; value: ValidatedPublication }
  | { success: false; errors: PublicationErrors };
