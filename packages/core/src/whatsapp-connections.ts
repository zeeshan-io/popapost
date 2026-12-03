export const WHATSAPP_POLICY_VERSION = "2026-11-23-v1";
export const WHATSAPP_GROUP_METADATA_POLICY_VERSION = "2026-11-23-groups-v1";
export type WhatsAppConnectionState = "new" | "pairing" | "working" | "offline" | "failed";
/** An id is a single immutable sender generation. Re-pairing creates another id. */
export interface WhatsAppSenderOption {
  id: string;
  label: string;
  state: WhatsAppConnectionState;
  enabled: boolean;
}
export function normalizeConnectionLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const label = value.trim();
  return label.length >= 2 && label.length <= 80 && !/[\x00-\x1f\x7f]/.test(label)
    && !/\d(?:[\s().+-]*\d){5,}/.test(label) && !/@/.test(label) ? label : null;
}
