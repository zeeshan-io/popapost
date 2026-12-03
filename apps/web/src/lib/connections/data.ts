import { organizationCapabilities, type WhatsAppSenderOption } from "@popapost/core";
import { getCurrentPostContext } from "@/lib/posts/context";

export type ConnectionCard = WhatsAppSenderOption & { ever_working: boolean; checked_at: string | null; cleanup_completed_at: string | null; group_metadata_accepted_at:string|null };
export type ApprovedGroup = { id: string; name: string; sender_id: string; is_active: boolean };
export type HeldPost = { id: string; title: string | null; sender_id: string | null; sender_label: string | null; reason: string; can_edit: boolean };
export async function loadConnections() {
  const current = await getCurrentPostContext({ requirePublishing: true });
  if (!current.success) return current;
  const { supabase, context } = current;
  const canManage = organizationCapabilities(context.role).canManageConnections;
  const columns = "id,label,state,enabled,ever_working,checked_at,cleanup_completed_at,group_metadata_accepted_at";
  const [active, pending, groups, held] = await Promise.all([
    supabase.from("whatsapp_senders").select(columns).eq("org_id",context.orgId).eq("enabled",true).order("created_at").limit(10),
    canManage ? supabase.from("whatsapp_senders").select(columns).eq("org_id",context.orgId).eq("enabled",false).is("cleanup_completed_at",null).order("created_at").limit(50) : { data: [], error: null },
    supabase.from("channels").select("id,name,sender_id,is_active").eq("org_id",context.orgId).eq("is_selected",true).not("sender_id","is",null).order("name").limit(1000),
    canManage ? supabase.rpc("held_whatsapp_posts",{ target_org_id:context.orgId }) : { data: [],error:null },
  ]);
  if (active.error || pending.error || groups.error || held.error) return { success:false as const,error:"WhatsApp connections could not be loaded. Refresh and try again." };
  return { success:true as const, canManage, timezone:context.timezone,
    connections:[...(active.data??[]),...(pending.data??[])] as ConnectionCard[],
    groups:(groups.data??[]) as ApprovedGroup[],held:(held.data??[]) as HeldPost[] };
}
