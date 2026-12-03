export interface SyncWhatsAppGroupsResult { error?: string; success?: string; }
/** Legacy global-session discovery is deliberately disabled. */
export async function syncWhatsAppGroups(): Promise<SyncWhatsAppGroupsResult> {
  return { error: "Use WhatsApp numbers to fetch and approve groups for a specific sender." };
}
