import type { WhatsAppConnectionState } from "@popapost/core";
import { WahaClient, WahaHttpError } from "./client";

function route(client: WahaClient) { return encodeURIComponent(client.sessionName); }
const storageKeys = ["messages", "chats", "labels", "contacts", "messageSecrets"] as const;
function privateStorage(value: unknown): boolean {
  const config = (value as { config?: { debug?: unknown; webhooks?: unknown; ignore?: Record<string,unknown>; gows?: { storage?: Record<string, unknown> } }; })?.config;
  return config?.debug === false && Array.isArray(config.webhooks) && config.webhooks.length === 0
    && ["status","groups","channels","broadcast"].every(key=>config.ignore?.[key]===true)
    && typeof config.gows?.storage?.groups === "boolean"
    && storageKeys.every(key => config.gows?.storage?.[key] === false);
}
async function requireSupportedProvider(client: WahaClient): Promise<void> {
  const info = await client.request<{version?:unknown;engine?:unknown}>("GET", "/api/server/version");
  const match = typeof info?.version === "string" ? /^(\d+)\.(\d+)\.(\d+)$/.exec(info.version) : null;
  // Earlier GOWS versions echoed storage flags without reliably honoring them.
  if (!match || info.engine !== "GOWS" || Number(match[1])*10000+Number(match[2])*100+Number(match[3]) < 20260801) {
    throw new Error("unsupported_private_session_provider");
  }
}
export function normalizeSessionState(value: unknown): WhatsAppConnectionState {
  if (value === "WORKING") return "working";
  if (value === "STARTING" || value === "SCAN_QR_CODE") return "pairing";
  if (value === "FAILED") return "failed";
  return "offline";
}
export async function getSessionState(client: WahaClient): Promise<WhatsAppConnectionState> {
  let response: { status?: unknown };
  try {
    response = await client.request<{ status?: unknown }>("GET", `/api/sessions/${route(client)}`);
  } catch (error) {
    if (error instanceof WahaHttpError && error.status === 404) return "new";
    throw error;
  }
  const state = normalizeSessionState(response?.status);
  if (state === "working") {
    if (!privateStorage(response)) return "failed";
    await requireSupportedProvider(client);
  }
  return state;
}
export async function startSession(client: WahaClient, options: { groupMetadata?: boolean } = {}): Promise<void> {
  const state = await getSessionState(client);
  if (state === "new") {
    await requireSupportedProvider(client);
    await client.request("POST", "/api/sessions", { name: client.sessionName, start: false, config: {
      debug: false, webhooks: [],
      ignore: { status: true, groups: true, channels: true, broadcast: true },
      gows: { storage: { messages: false, groups: options.groupMetadata === true, chats: false, labels: false, contacts: false, messageSecrets: false } },
    } });
    const configured = await client.request("GET", `/api/sessions/${route(client)}`);
    if (!privateStorage(configured)) {
      await deleteSession(client);
      throw new Error("private_storage_unavailable");
    }
    await client.request("POST", `/api/sessions/${route(client)}/start`);
  } else if (state === "offline" || state === "failed") {
    await requireSupportedProvider(client);
    const configured = await client.request("GET", `/api/sessions/${route(client)}`);
    if (!privateStorage(configured)) throw new Error("private_storage_unavailable");
    await client.request("POST", `/api/sessions/${route(client)}/restart`);
  }
  if (options.groupMetadata) await enableGroupMetadata(client);
}

/** Caller must record the owner's metadata consent before enabling this cache. */
export async function enableGroupMetadata(client: WahaClient): Promise<void> {
  const current = await client.request<{config?: {gows?: {storage?: Record<string,unknown>}; [key:string]:unknown}}>("GET", `/api/sessions/${route(client)}`);
  if (!privateStorage(current)) throw new Error("private_storage_unavailable");
  if (current.config?.gows?.storage?.groups === true) return;
  await requireSupportedProvider(client);
  await client.request("PUT", `/api/sessions/${route(client)}`, {config: {
    ...current.config,
    gows: {...current.config?.gows, storage: {...current.config?.gows?.storage, groups:true}},
  }});
  const configured = await client.request<{config?:{gows?:{storage?:{groups?:unknown}}}}>("GET", `/api/sessions/${route(client)}`);
  if (!privateStorage(configured) || configured.config?.gows?.storage?.groups !== true) throw new Error("group_metadata_unavailable");
}
export async function deleteSession(client: WahaClient): Promise<void> {
  try { await client.request("DELETE", `/api/sessions/${route(client)}`); }
  catch (error) { if (!(error instanceof WahaHttpError && error.status === 404)) throw error; }
}
export async function getPairingQr(client: WahaClient): Promise<{ data: string; expiresInSeconds: number }> {
  const response = await client.request<{ data?: unknown; mimetype?: unknown }>("GET", `/api/${route(client)}/auth/qr`);
  if (response?.mimetype !== "image/png" || typeof response.data !== "string"
    || response.data.length > 256_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(response.data)) throw new Error("invalid_pairing_response");
  return { data: response.data, expiresInSeconds: 20 };
}
export async function requestPairingCode(client: WahaClient, phone: string): Promise<{ code: string }> {
  if (!/^\+?[1-9]\d{7,14}$/.test(phone)) throw new Error("invalid_pairing_phone");
  const response = await client.request<{ code?: unknown }>("POST", `/api/${route(client)}/auth/request-code`, { phoneNumber: phone.replace(/^\+/, "") });
  if (typeof response?.code !== "string" || !/^[A-Z0-9-]{6,16}$/.test(response.code)) throw new Error("invalid_pairing_response");
  return { code: response.code };
}
