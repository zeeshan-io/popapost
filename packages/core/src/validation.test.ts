import { describe, expect, it } from "vitest";
import { POST_IMAGE_MAX_BYTES, type PublicationInput } from "./publication";
import {
  hasJpegSignature,
  detectPostImageMimeType,
  isUuid,
  toLocalDateTimeInputValue,
  validatePublication,
} from "./validation";

const NOW = "2026-07-27T16:00:00Z";

function validInput(overrides: Partial<PublicationInput> = {}): PublicationInput {
  return {
    title: "Community dinner",
    caption: "Dinner is this Friday 🌿",
    channelIds: ["75dbeb16-8b54-44a8-a092-4768cd89eaad"],
    scheduledLocal: "2026-07-27T13:00",
    timezone: "America/Toronto",
    media: { mimeType: "image/jpeg", size: 200_000 },
    ...overrides,
  };
}

describe("validatePublication", () => {
  it("normalizes valid Unicode publication input and stores UTC", () => {
    const result = validatePublication(validInput({ title: "  Dinner 🌿  " }), NOW);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.value.title).toBe("Dinner 🌿");
      expect(result.value.caption).toBe("Dinner is this Friday 🌿");
      expect(result.value.scheduledAt).toBe("2026-07-27T17:00:00Z");
    }
  });

  it("rejects a blank caption", () => {
    const result = validatePublication(validInput({ caption: "   " }), NOW);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.errors.caption).toBe("Caption is required.");
  });

  it("rejects duplicate channels", () => {
    const id = "75dbeb16-8b54-44a8-a092-4768cd89eaad";
    const result = validatePublication(validInput({ channelIds: [id, id] }), NOW);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.errors.channels).toMatch(/only once/);
  });

  it("rejects non-JPEG and oversized media", () => {
    const wrongType = validatePublication(
      validInput({ media: { mimeType: "image/png", size: 1_000 } }),
      NOW
    );
    const tooLarge = validatePublication(
      validInput({ media: { mimeType: "image/jpeg", size: POST_IMAGE_MAX_BYTES + 1 } }),
      NOW
    );

    expect(wrongType.success).toBe(false);
    expect(tooLarge.success).toBe(false);
  });

  it("rejects past schedules", () => {
    const result = validatePublication(validInput({ scheduledLocal: "2026-07-27T10:00" }), NOW);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.errors.schedule).toMatch(/future/);
  });

  it("rejects daylight-saving gaps and repeated local times", () => {
    const gap = validatePublication(validInput({ scheduledLocal: "2026-03-08T02:30" }), NOW);
    const repeated = validatePublication(
      validInput({ scheduledLocal: "2026-11-01T01:30" }),
      NOW
    );

    expect(gap.success).toBe(false);
    expect(repeated.success).toBe(false);
  });
});

describe("hasJpegSignature", () => {
  it("accepts JPEG markers and rejects spoofed content", () => {
    expect(hasJpegSignature(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xd9]))).toBe(true);
    expect(hasJpegSignature(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
  });
});

describe("publication edit helpers", () => {
  it("validates UUIDs without accepting partial values", () => {
    expect(isUuid("75dbeb16-8b54-44a8-a092-4768cd89eaad")).toBe(true);
    expect(isUuid("75dbeb16-8b54-44a8-a092-4768cd89eaad-extra")).toBe(false);
  });

  it("formats a stored instant for an organization-local datetime input", () => {
    expect(
      toLocalDateTimeInputValue(
        "2026-07-29T16:00:00Z",
        "America/Toronto"
      )
    ).toBe("2026-07-29T12:00");
    expect(toLocalDateTimeInputValue("invalid", "America/Toronto")).toBeNull();
  });
});
describe("poster MIME detection",()=>{
 const png=Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6WQAAAAASUVORK5CYII=","base64"));
 it("distinguishes JPEG and native PNG and rejects truncated/spoofed PNG bytes",()=>{
  expect(detectPostImageMimeType(Uint8Array.from([255,216,255,0,255,217]))).toBe("image/jpeg");
  expect(detectPostImageMimeType(png)).toBe("image/png");
  expect(detectPostImageMimeType(png.slice(0,-1))).toBeNull();
  const spoof=png.slice();spoof[12]=0;expect(detectPostImageMimeType(spoof)).toBeNull();
 });
});
