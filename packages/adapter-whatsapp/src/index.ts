// @popapost/adapter-whatsapp — WAHA HTTP client for WhatsApp delivery

export { WahaClient, WahaHttpError } from "./client";
export { getSessionState, normalizeSessionState, startSession, enableGroupMetadata, deleteSession, getPairingQr, requestPairingCode } from "./sessions";
export { getGroups, checkGroupAccess } from "./groups";
export {
	InvalidWahaResponseError,
	sendImage,
	sendText,
	type SendImagePayload,
	type SendImageResult,
} from "./send";
