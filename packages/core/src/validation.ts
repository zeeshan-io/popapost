import { Temporal } from "@js-temporal/polyfill";
import {
  POST_CAPTION_MAX_LENGTH,
  POST_IMAGE_MAX_BYTES,
  POST_IMAGE_MIME_TYPE,
  POST_TITLE_MAX_LENGTH,
  type PublicationErrors,
  type PublicationInput,
  type PublicationValidationResult,
} from "./publication";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function toLocalDateTimeInputValue(
  instant: string,
  timezone: string
): string | null {
  try {
    return Temporal.Instant.from(instant)
      .toZonedDateTimeISO(timezone)
      .toPlainDateTime()
      .toString({ smallestUnit: "minute" });
  } catch {
    return null;
  }
}

export function toScheduledInstant(local: string, timezone: string): string | null {
  try { return Temporal.PlainDateTime.from(local).toZonedDateTime(timezone, { disambiguation: "reject" }).toInstant().toString(); }
  catch { return null; }
}

export function validatePublication(
  input: PublicationInput,
  now: string = Temporal.Now.instant().toString()
): PublicationValidationResult {
  const errors: PublicationErrors = {};
  const title = input.title.trim();
  const caption = input.caption.trim();
  const channelIds = input.channelIds.map((id) => id.trim());

  if (title.length > POST_TITLE_MAX_LENGTH) {
    errors.title = `Title must be ${POST_TITLE_MAX_LENGTH} characters or fewer.`;
  }

  if (!caption) {
    errors.caption = "Caption is required.";
  } else if (caption.length > POST_CAPTION_MAX_LENGTH) {
    errors.caption = `Caption must be ${POST_CAPTION_MAX_LENGTH} characters or fewer.`;
  }

  if (channelIds.length === 0) {
    errors.channels = "Choose at least one publishing group.";
  } else if (channelIds.some((id) => !isUuid(id))) {
    errors.channels = "One or more publishing groups are invalid.";
  } else if (new Set(channelIds).size !== channelIds.length) {
    errors.channels = "Each publishing group can be selected only once.";
  }

  if (input.media.mimeType !== POST_IMAGE_MIME_TYPE) {
    errors.image = "Choose a JPEG image.";
  } else if (!Number.isInteger(input.media.size) || input.media.size <= 0) {
    errors.image = "The selected image is empty or invalid.";
  } else if (input.media.size > POST_IMAGE_MAX_BYTES) {
    errors.image = "The JPEG must be 6 MB or smaller.";
  }

  let scheduledAt: string | undefined;
  try {
    const plainDateTime = Temporal.PlainDateTime.from(input.scheduledLocal);
    const zonedDateTime = plainDateTime.toZonedDateTime(input.timezone, {
      disambiguation: "reject",
    });
    const instant = zonedDateTime.toInstant();

    if (Temporal.Instant.compare(instant, Temporal.Instant.from(now)) <= 0) {
      errors.schedule = "Choose a future date and time.";
    } else {
      scheduledAt = instant.toString();
    }
  } catch {
    errors.schedule =
      "Choose a valid local date and time. Times skipped or repeated by daylight saving are not supported.";
  }

  if (Object.keys(errors).length > 0 || !scheduledAt) {
    return { success: false, errors };
  }

  return {
    success: true,
    value: {
      title: title || null,
      caption,
      channelIds,
      scheduledAt,
      scheduledLocal: input.scheduledLocal,
      timezone: input.timezone,
      media: input.media,
    },
  };
}

export function hasJpegSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff &&
    bytes[bytes.length - 2] === 0xff &&
    bytes[bytes.length - 1] === 0xd9
  );
}

/** Detect supported poster bytes rather than trusting the file name or browser MIME. */
export function detectPostImageMimeType(bytes: Uint8Array): "image/jpeg" | "image/png" | null {
  if (hasJpegSignature(bytes)) return "image/jpeg";
  const signature = [137,80,78,71,13,10,26,10];
  const iend = [0,0,0,0,73,69,78,68,174,66,96,130];
  if (bytes.length >= 57 && signature.every((value,index)=>bytes[index]===value)
    && [0,0,0,13,73,72,68,82].every((value,index)=>bytes[8+index]===value)
    && iend.every((value,index)=>bytes[bytes.length-12+index]===value)) return "image/png";
  return null;
}
