import { WahaClient, WahaHttpError } from "./client";

interface WahaGroup {
  JID: string;
  Name: string;
  ParticipantCount?: number;
  Participants?: unknown[];
}

export interface NormalizedGroup {
  jid: string;
  name: string;
  participantCount: number;
}

/**
 * Discover all WhatsApp groups visible to the linked account.
 * GOWS uses Name/JID/ParticipantCount (not subject/id).
 */
export async function getGroups(client: WahaClient): Promise<NormalizedGroup[]> {
  const groups = new Map<string, NormalizedGroup>();
  const limit = 100;
  let offset = 0;

  while (true) {
    if (offset >= 2000) throw new Error("group_discovery_limit");
    const page = await client.request<WahaGroup[]>(
      "GET",
      `/api/${encodeURIComponent(client.sessionName)}/groups?limit=${limit}&offset=${offset}&sortBy=subject&sortOrder=asc`
    );
    if (!Array.isArray(page)) throw new Error("invalid_group_response");

    for (const g of page) {
      const jid = typeof g.JID === "string" ? g.JID.trim() : "";
      const name =
        (typeof g.Name === "string" ? g.Name.trim() : "") ||
        "Unnamed WhatsApp group";

      if (!/^[0-9]+(?:-[0-9]+)?@g\.us$/.test(jid)) {
        throw new Error("WAHA returned an invalid WhatsApp group record");
      }

      const reportedCount =
        typeof g.ParticipantCount === "number" && g.ParticipantCount > 0
          ? Math.trunc(g.ParticipantCount)
          : 0;
      const participantCount =
        reportedCount || (Array.isArray(g.Participants) ? g.Participants.length : 0);

      groups.set(jid, { jid, name, participantCount });
    }

    if (page.length < limit) break;
    offset += limit;
  }

  return [...groups.values()];
}

/** Account and participant identifiers are compared transiently, never returned. */
export async function checkGroupAccess(client: WahaClient, jid: string): Promise<"allowed" | "denied" | "unknown"> {
  if (!/^[0-9]+(?:-[0-9]+)?@g\.us$/.test(jid)) return "denied";
  const base = `/api/${encodeURIComponent(client.sessionName)}/groups/${encodeURIComponent(jid)}`;
  try {
    await client.request("GET", base);
    const [settings, me, participants] = await Promise.all([
      client.request<{ adminsOnly?: unknown }>("GET", `${base}/settings/security/messages-admin-only`),
      client.request<{ id?: unknown; lid?: unknown; jid?: unknown }>("GET", `/api/sessions/${encodeURIComponent(client.sessionName)}/me`),
      client.request<Array<{ id?: unknown; pn?: unknown; role?: unknown }>>("GET", `${base}/participants/v2`),
    ]);
    if (typeof settings?.adminsOnly !== "boolean" || !Array.isArray(participants)) return "unknown";
    const normalize = (id: unknown) => typeof id === "string" ? id.replace(/:\d+@/, "@").replace(/@s\.whatsapp\.net$/, "@c.us") : "";
    const ids = new Set([me?.id, me?.lid, me?.jid].map(normalize).filter(Boolean));
    if (!ids.size) return "unknown";
    const own = participants.find(p => ids.has(normalize(p.id)) || ids.has(normalize(p.pn)));
    if (!own || own.role === "left") return "denied";
    if (!["participant", "admin", "superadmin"].includes(String(own.role))) return "unknown";
    return !settings.adminsOnly || own.role === "admin" || own.role === "superadmin" ? "allowed" : "denied";
  } catch (error) {
    return error instanceof WahaHttpError && [403,404].includes(error.status) ? "denied" : "unknown";
  }
}
