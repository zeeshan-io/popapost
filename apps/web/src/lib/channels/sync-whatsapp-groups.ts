import { getGroups, WahaClient } from "@popapost/adapter-whatsapp";
import { createClient } from "@/lib/supabase/server";

export interface SyncWhatsAppGroupsResult {
  error?: string;
  success?: string;
}

export async function syncWhatsAppGroups(): Promise<SyncWhatsAppGroupsResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Your session expired. Sign in and try again." };
  }

  const { data: membership, error: membershipError } = await supabase
    .from("memberships")
    .select("org_id, role")
    .eq("user_id", user.id)
    .in("role", ["owner", "admin"])
    .limit(1)
    .maybeSingle();

  if (membershipError || !membership) {
    return { error: "Only organization owners and admins can sync channels." };
  }

  const apiKey = process.env.WAHA_API_KEY;
  if (!apiKey) {
    return { error: "WhatsApp sync is not configured on this server." };
  }

  try {
    const client = new WahaClient({
      baseUrl: process.env.WAHA_BASE_URL ?? "http://127.0.0.1:8888",
      apiKey,
      session: process.env.WAHA_SESSION ?? "default",
    });
    const groups = await getGroups(client);
    const { data: syncedCount, error } = await supabase.rpc(
      "sync_whatsapp_channels",
      {
        target_org_id: membership.org_id,
        discovered_groups: groups.map((group) => ({
          jid: group.jid,
          name: group.name,
          participant_count: group.participantCount,
        })),
      }
    );

    if (error) {
      return { error: "Groups were discovered, but could not be saved." };
    }

    const count = typeof syncedCount === "number" ? syncedCount : groups.length;
    return {
      success: `Synced ${count} WhatsApp ${count === 1 ? "group" : "groups"}.`,
    };
  } catch (error) {
    console.error("WhatsApp group sync failed", error);
    return {
      error: "Could not reach WhatsApp. Check that WAHA is running and connected.",
    };
  }
}
