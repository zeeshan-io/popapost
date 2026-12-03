import { currentTenant } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { organizationCapabilities } from "@popapost/core";
import type { CurrentPostContext } from "./types";

export async function getCurrentPostContext(options: { requirePublishing?: boolean; requireOwner?: boolean } = {}): Promise<
  | { success: true; context: CurrentPostContext; supabase: Awaited<ReturnType<typeof createClient>> }
  | { success: false; error: string }
> {
  const tenant=await currentTenant();
  if(tenant.kind==="denied")return {success:false,error:"This address is not configured for a workspace."};
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Your session expired. Sign in and try again." };
  }

  let orgId:string|undefined,role:string|undefined;
  if(tenant.kind==="bound"){
    const access=await supabase.rpc("workspace_role",{target_org:tenant.orgId});
    if(!access.error&&access.data){orgId=tenant.orgId;role=access.data;}
  }else{
    const membership=await supabase.from("memberships").select("org_id,role").eq("user_id",user.id).order("created_at").limit(1).maybeSingle();
    if(membership.data){orgId=membership.data.org_id;role=membership.data.role;}
  }
  if(!orgId||!role)return {success:false,error:"Your organization could not be resolved."};
  const membership={org_id:orgId,role:role as import("@popapost/core").MembershipRole};

  if (options.requirePublishing && !organizationCapabilities(membership.role).canPublish) {
    return { success: false, error: "Only the organization owner and administrators can manage content and schedules." };
  }
  if (options.requireOwner && !organizationCapabilities(membership.role).canManageConnections) {
    return { success: false, error: "Only the organization owner can change account settings." };
  }

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("timezone")
    .eq("id", membership.org_id)
    .single();

  if (organizationError || !organization) {
    return { success: false, error: "Your organization timezone could not be resolved." };
  }

  return {
    success: true,
    context: {
      userId: user.id,
      orgId: membership.org_id,
      timezone: organization.timezone,
      role: membership.role,
    },
    supabase,
  };
}
