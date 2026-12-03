import {accessBroker} from "@/lib/access/broker";
import { isInvitationToken, isUuid, normalizeInvitationEmail, organizationCapabilities } from "@popapost/core";
import {currentTenant} from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { getCurrentPostContext } from "@/lib/posts/context";

export type TeamResult = { success: true } | { success: false; error: string };
export type TeamMember = { membership_id: string; user_id: string; email: string; role: string; joined_at: string };
export type TeamInvitation = { id: string; email: string; expires_at: string };

async function ownerContext() {
  const current = await getCurrentPostContext();
  if (!current.success) return current;
  if (!organizationCapabilities(current.context.role).canManageTeam) {
    return { success: false as const, error: "Only the owner and administrators can invite the team." };
  }
  return current;
}

function failure(message?: string): { success: false; error: string } {
  const error = message?.includes("team_already_member") ? "This account already belongs to an organization."
    : message?.includes("team_pending_invitation") ? "An invitation is already pending for this email. Revoke it before creating another."
    : message?.includes("team_invitation_limit") ? "There are too many pending invitations. Revoke unused invitations first."
    : message?.includes("team_invitation_unavailable") ? "This invitation is expired, revoked, or unavailable to your account."
    : message?.includes("team_email_verification_required") ? "Sign in with the invited email address and confirm it before joining."
    : "The team request could not be completed. Refresh and try again.";
  return { success: false, error };
}

export async function loadTeam() {
  const current = await ownerContext();
  if (!current.success) return current;
  const { supabase, context } = current;
  const result=await supabase.rpc("manual_team_snapshot",{target_org:context.orgId});
  if(result.error||!result.data)return failure();
  return {success:true as const,members:result.data.members as TeamMember[],invitations:result.data.invitations as TeamInvitation[]};
}

export async function createTeamInvitation(input: { id: string; email: string; tokenHash: string }) {
  if (!input || typeof input !== "object") return failure();
  const email = normalizeInvitationEmail(input.email);
  if (!email || !isUuid(input.id) || !isInvitationToken(input.tokenHash)) return failure();
  const current = await ownerContext();
  if (!current.success) return current;
  const result=await accessBroker({action:"create",orgId:current.context.orgId,id:input.id,email,tokenHash:input.tokenHash,role:"admin"},true);
  return result.success?{success:true as const,expiresAt:new Date(Date.now()+7*86400000).toISOString()}:{success:false as const,error:result.error};
}

export async function revokeTeamInvitation(invitationId: string): Promise<TeamResult> {
  if (!isUuid(invitationId)) return failure();
  const current = await ownerContext();
  if (!current.success) return current;
  const { error } = await current.supabase.rpc("revoke_manual_invitation", { target_id: invitationId });
  return error ? failure(error.message) : { success: true };
}

export async function removeTeamAdministrator(membershipId: string): Promise<TeamResult> {
  if (!isUuid(membershipId)) return failure();
  const current = await ownerContext();
  if (!current.success) return current;
  const { error } = await current.supabase.rpc("remove_team_administrator", { target_org_id: current.context.orgId, target_membership_id: membershipId });
  return error ? failure(error.message) : { success: true };
}

export async function resolveTeamInvitation(token: string) {
  if (!isInvitationToken(token)) return failure("team_invitation_unavailable");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false as const, error: "Sign in to review this invitation." };
  const tenant=await currentTenant();if(tenant.kind==="denied")return failure();
  const {data,error}=tenant.kind==="bound"?await supabase.rpc("resolve_team_invitation_for_org",{invitation_token:token,target_org:tenant.orgId}):await supabase.rpc("resolve_team_invitation",{invitation_token:token});
  const invitation = data?.[0] as { organization_name: string; email: string; expires_at: string } | undefined;
  return error || !invitation ? failure(error?.message) : { success: true as const, invitation };
}

export async function acceptTeamInvitation(token: string): Promise<TeamResult> {
  if (!isInvitationToken(token)) return failure("team_invitation_unavailable");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "Sign in before accepting the invitation." };
  const tenant=await currentTenant();if(tenant.kind==="denied")return failure();
  const {error}=tenant.kind==="bound"?await supabase.rpc("accept_team_invitation_for_org",{invitation_token:token,target_org:tenant.orgId}):await supabase.rpc("accept_team_invitation",{invitation_token:token});
  return error ? failure(error.message) : { success: true };
}

export async function regenerateTeamInvitation(id:string,tokenHash:string){
 if(!isUuid(id)||!isInvitationToken(tokenHash))return failure();
 const current=await ownerContext();if(!current.success)return current;
 return accessBroker({action:"regenerate",id,tokenHash},true);
}
