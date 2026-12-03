import { isUuid, normalizeConnectionLabel, toScheduledInstant, WHATSAPP_POLICY_VERSION, WHATSAPP_GROUP_METADATA_POLICY_VERSION, type WhatsAppConnectionState } from "@popapost/core";
import { WahaClient, getSessionState, startSession, enableGroupMetadata, deleteSession, getPairingQr, requestPairingCode, getGroups, checkGroupAccess } from "@popapost/adapter-whatsapp";
import { getCurrentPostContext } from "@/lib/posts/context";
import { consumeCandidate, forgetDiscovery, getCandidate, stageGroups } from "./discovery";

export type ConnectionResult = { success: true; warning?: string } | { success: false; error: string };
export type ConnectionStatusResult = { success: true; observation?: { state: WhatsAppConnectionState; checkedAt: string } } | { success: false; error: string };
export type SenderRuntime = { id: string; org_id: string; session_ref: string; state: string; enabled: boolean; ever_working: boolean; revision: number };
function failure(message?: string): { success: false; error: string } {
  return { success: false, error: message?.includes("number_label_in_use") ? "Another number already uses this label. Choose a different label."
    : message?.includes("number_label_changed") ? "This label was edited elsewhere. Refresh and try again."
    : message?.includes("connection_limit") ? "This organization has reached its current connection limit."
    : message?.includes("delivery_review_required") ? "Delivery processing has started. Keep this post held and review its existing outcomes before creating another."
    : message?.includes("connection_not_ready") ? "Refresh the chosen number and confirm it is connected before rescheduling."
    : message?.includes("destination_review_required") ? "Review and approve the destinations before rescheduling."
    : "The connection request could not be completed. Refresh and try again." };
}
function provider(session: string) {
  if (!process.env.WAHA_API_KEY) throw new Error("connection_service_unconfigured");
  return new WahaClient({ baseUrl: process.env.WAHA_BASE_URL ?? "http://127.0.0.1:8888", apiKey: process.env.WAHA_API_KEY, session, requestTimeoutMs: 15_000 });
}
async function ownerRuntime(id: string, includeMetadata = true) {
  if (!isUuid(id)) return failure();
  const current = await getCurrentPostContext({ requireOwner: true });
  if (!current.success) return current;
  const [result, metadata] = await Promise.all([
    current.supabase.rpc("whatsapp_sender_runtime", { target_id: id }),
    includeMetadata ? current.supabase.from("whatsapp_senders").select("group_metadata_accepted_at").eq("id",id).eq("org_id",current.context.orgId).single() : { data: null, error: null },
  ]);
  const runtime = result.data?.[0] as SenderRuntime | undefined;
  if (result.error || !runtime || runtime.org_id !== current.context.orgId) return failure();
  if(metadata.error)return failure();
  return { ...current, runtime: {...runtime,group_metadata_accepted_at:(metadata.data?.group_metadata_accepted_at ?? null) as string|null} };
}
async function observe(current: Awaited<ReturnType<typeof ownerRuntime>> & { success: true }, state: string) {
  const result = await current.supabase.rpc("observe_whatsapp_sender", { target_id: current.runtime.id, expected_revision: current.runtime.revision, observed_state: state });
  return !result.error && result.data === true;
}
async function cleanup(id: string): Promise<boolean> {
  const current = await ownerRuntime(id);
  if (!current.success || current.runtime.enabled) return false;
  try {
    await deleteSession(provider(current.runtime.session_ref));
    const result = await current.supabase.rpc("complete_whatsapp_cleanup", { target_id: id });
    return !result.error;
  } catch { return false; }
}

export async function addConnection(input: { id: string; label: string; accepted: boolean; metadataPolicy:string; replaces?: string }) {
  if (!input || !isUuid(input.id) || !normalizeConnectionLabel(input.label) || input.accepted !== true || input.metadataPolicy!==WHATSAPP_GROUP_METADATA_POLICY_VERSION || (input.replaces && !isUuid(input.replaces))) {
    return { success: false as const, error: "Enter a short label without a phone number and accept the connection policy." };
  }
  const current = await getCurrentPostContext({ requireOwner: true });
  if (!current.success) return current;
  const created = await current.supabase.rpc("create_whatsapp_sender", { target_org_id: current.context.orgId, target_id: input.id,
    connection_label: normalizeConnectionLabel(input.label), accepted_policy: WHATSAPP_POLICY_VERSION, replacement_id: input.replaces ?? null });
  if (created.error) return failure(created.error.message);
  const consent=await current.supabase.rpc("accept_whatsapp_group_metadata",{target_id:input.id,accepted_policy:input.metadataPolicy});
  if(consent.error)return failure();
  let cleanupPending = false;
  if (input.replaces) { forgetDiscovery(input.replaces); cleanupPending = !await cleanup(input.replaces); }
  const started = await restartConnection(input.id);
  return { success: true as const, warning: cleanupPending ? "Old sender is disabled; credential cleanup needs another attempt."
    : !started.success ? "Connection saved. The connection service needs attention before pairing." : undefined };
}

export async function refreshConnection(id: string): Promise<ConnectionStatusResult> {
  const current = await ownerRuntime(id, false);
  if (!current.success) return current;
  if (!current.runtime.enabled) return { success: true };
  let state: Awaited<ReturnType<typeof getSessionState>>;
  try { state = await getSessionState(provider(current.runtime.session_ref)); } catch { state = "offline"; }
  return await observe(current, state) ? { success: true, observation: { state, checkedAt: new Date().toISOString() } } : failure();
}
export async function renameConnection(id:string,label:unknown,expectedLabel:unknown):Promise<ConnectionResult> {
  const normalized=normalizeConnectionLabel(label);
  if(!isUuid(id)||!normalized||typeof expectedLabel!=="string"||expectedLabel.length>80){
    return {success:false,error:"Enter a label with 2–80 characters, without a phone number."};
  }
  const current=await getCurrentPostContext({requireOwner:true});
  if(!current.success)return current;
  const result=await current.supabase.rpc("rename_whatsapp_sender",{target_id:id,new_label:normalized,expected_label:expectedLabel});
  return result.error?failure(result.error.message):{success:true};
}
export async function restartConnection(id: string): Promise<ConnectionResult> {
  const current = await ownerRuntime(id);
  if (!current.success) return current;
  if (!current.runtime.enabled) return failure();
  try {
    const client = provider(current.runtime.session_ref);
    if (current.runtime.ever_working && await getSessionState(client) === "new") return { success: false, error: "Use Reconnect / replace to pair again. Old schedules will keep their original sender." };
    await startSession(client,{groupMetadata:!!current.runtime.group_metadata_accepted_at});
    return await observe(current, await getSessionState(client)) ? { success: true } : failure();
  } catch { return { success: false, error: "The connection service could not start a private session. Check its configuration and supported WAHA version." }; }
}
export async function disconnectConnection(id: string): Promise<ConnectionResult> {
  const current = await ownerRuntime(id);
  if (!current.success) return current;
  const disabled = await current.supabase.rpc("disable_whatsapp_sender", { target_id: id });
  if (disabled.error) return failure();
  forgetDiscovery(id);
  return { success: true, warning: await cleanup(id) ? undefined : "Delivery is disabled. Session cleanup is pending; retry when the connection service is reachable." };
}
async function pairingRuntime(id: string) {
  const current = await ownerRuntime(id, false);
  if (!current.success) return current;
  if (!current.runtime.enabled || current.runtime.ever_working) return { success: false as const, error: "Use Reconnect / replace before pairing an existing number again." };
  return current;
}
export async function connectionQr(id: string) {
  const current = await pairingRuntime(id);
  if (!current.success) return current;
  try {
    const qr = await getPairingQr(provider(current.runtime.session_ref));
    const fresh = await pairingRuntime(id);
    return fresh.success ? { success: true as const, ...qr } : fresh;
  } catch { return { success: false as const, error: "The QR is not ready. Start the connection and try again." }; }
}
export async function connectionCode(id: string, phone: string) {
  if (typeof phone !== "string" || !/^\+?[1-9]\d{7,14}$/.test(phone)) return { success: false as const, error: "Enter the phone number with country code, using digits and an optional leading +." };
  const current = await pairingRuntime(id);
  if (!current.success) return current;
  try {
    const result = await requestPairingCode(provider(current.runtime.session_ref), phone);
    const fresh = await pairingRuntime(id);
    return fresh.success ? { success: true as const, code: result.code, expiresInSeconds: 20 } : fresh;
  } catch { return { success: false as const, error: "A pairing code could not be requested. Try the QR option." }; }
}
export async function discoverConnectionGroups(id: string) {
  const current = await ownerRuntime(id);
  if (!current.success) return current;
  if (!current.runtime.enabled) return failure();
  if (!current.runtime.group_metadata_accepted_at) return {success:false as const,error:"Enable group discovery for this number first. Incoming messages will remain disabled."};
  try {
    const client = provider(current.runtime.session_ref);
    await enableGroupMetadata(client);
    if (await getSessionState(client) !== "working") return { success: false as const, error: "Connect this number before fetching groups." };
    const groups = await getGroups(client);
    return { success: true as const, groups: stageGroups(current.context.userId, current.context.orgId, id, groups) };
  } catch { return { success: false as const, error: "Groups could not be fetched. Refresh the connection and try again." }; }
}
export async function enableConnectionGroupDiscovery(id:string,acceptedPolicy:string):Promise<ConnectionResult> {
  if(acceptedPolicy!==WHATSAPP_GROUP_METADATA_POLICY_VERSION)return failure();
  const current=await ownerRuntime(id);
  if(!current.success)return current;
  if(!current.runtime.enabled)return failure();
  const consent=await current.supabase.rpc("accept_whatsapp_group_metadata",{target_id:id,accepted_policy:acceptedPolicy});
  if(consent.error)return failure();
  try{
    const client=provider(current.runtime.session_ref);
    await enableGroupMetadata(client);
    await observe(current,await getSessionState(client));
    return {success:true,warning:"Group discovery enabled. The connection may take a few seconds to refresh; then fetch groups."};
  }catch{return {success:false,error:"Your preference is saved. The connection service could not update yet; try enabling group discovery again."};}
}
export async function approveConnectionGroup(id: string, token: string): Promise<ConnectionResult> {
  const current = await ownerRuntime(id);
  if (!current.success) return current;
  const candidate = getCandidate(token, current.context.userId, current.context.orgId, id);
  if (!candidate || !current.runtime.enabled) return { success: false, error: "This group selection expired. Fetch groups again." };
  try {
    if (await checkGroupAccess(provider(current.runtime.session_ref), candidate.jid) !== "allowed") return { success: false, error: "This number’s permission to post could not be verified for that group." };
    const result = await current.supabase.rpc("approve_whatsapp_group", { target_sender_id: id, group_jid: candidate.jid, group_name: candidate.name, participant_count: candidate.count });
    if (result.error) return failure();
    consumeCandidate(token);
    return { success: true };
  } catch { return failure(); }
}
export async function recoverConnectionPost(id: string, scheduledLocal: string): Promise<ConnectionResult> {
  const current = await getCurrentPostContext({ requireOwner: true });
  if (!current.success) return current;
  if (!isUuid(id)) return failure();
  const post = await current.supabase.from("posts").select("sender_id").eq("id",id).eq("org_id",current.context.orgId).single();
  if (post.error || !post.data.sender_id) return { success: false, error: "Edit this post to select and review a connected sender first." };
  const refreshed = await refreshConnection(post.data.sender_id);
  if (!refreshed.success) return refreshed;
  try {
    const scheduled = toScheduledInstant(scheduledLocal, current.context.timezone);
    if (!scheduled) return { success: false, error: "Choose a valid future local time. Repeated or skipped daylight-saving times are not supported." };
    const result = await current.supabase.rpc("recover_whatsapp_post", { target_post_id: id, target_scheduled_at: scheduled });
    return result.error ? failure(result.error.message) : { success: true };
  } catch { return { success: false, error: "Choose a valid future time in the organization timezone." }; }
}
export async function cancelConnectionPost(id: string): Promise<ConnectionResult> {
  const current = await getCurrentPostContext({ requireOwner: true });
  if (!current.success) return current;
  if (!isUuid(id)) return failure();
  const result = await current.supabase.rpc("cancel_whatsapp_post", { target_post_id: id });
  return result.error ? failure(result.error.message) : { success: true };
}
