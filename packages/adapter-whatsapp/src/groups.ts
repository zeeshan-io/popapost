import { WahaClient } from "./client";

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
    const page = await client.request<WahaGroup[]>(
      "GET",
      `/api/${client.sessionName}/groups?limit=${limit}&offset=${offset}&sortBy=subject&sortOrder=asc`
    );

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
