import type { SupabaseClient } from "@supabase/supabase-js";

export async function verifyPublishingChannels(
  supabase: SupabaseClient,
  orgId: string,
  channelIds: string[],
  senderId: string
): Promise<boolean> {
  if (!senderId) return false;
  const sender = await supabase.from("whatsapp_senders").select("id").eq("org_id",orgId).eq("id",senderId).eq("enabled",true).maybeSingle();
  if (sender.error || !sender.data) return false;
  const { data, error } = await supabase
    .from("channels")
    .select("id")
    .eq("org_id", orgId)
    .eq("platform", "whatsapp")
    .eq("sender_id", senderId)
    .eq("is_active", true)
    .eq("is_selected", true)
    .in("id", channelIds);

  return !error && data.length === channelIds.length;
}
