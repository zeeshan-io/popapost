import { randomUUID } from "node:crypto";

type Candidate = { actor: string; org: string; sender: string; expires: number; jid: string; name: string; count: number };
const scope = globalThis as typeof globalThis & { popapostCandidates?: Map<string, Candidate> };
const candidates = scope.popapostCandidates ??= new Map();
export function forgetDiscovery(sender: string, actor?: string) {
  for (const [token, item] of candidates) if (item.sender === sender && (!actor || item.actor === actor)) candidates.delete(token);
}
export function stageGroups(actor: string, org: string, sender: string, groups: Array<{ jid: string; name: string; participantCount: number }>) {
  forgetDiscovery(sender, actor);
  if (groups.length > 500 || candidates.size + groups.length > 4000) throw new Error("discovery_capacity");
  const expires = Date.now() + 5 * 60_000;
  return groups.map(group => {
    const token = randomUUID();
    candidates.set(token, { actor, org, sender, expires, jid: group.jid, name: group.name.slice(0, 200), count: group.participantCount });
    const timer = setTimeout(() => candidates.delete(token), expires - Date.now());
    timer.unref();
    return { token, name: group.name.slice(0, 200), participantCount: group.participantCount };
  });
}
export function getCandidate(token: string, actor: string, org: string, sender: string) {
  const candidate = candidates.get(token);
  if (!candidate || candidate.expires <= Date.now() || candidate.actor !== actor || candidate.org !== org || candidate.sender !== sender) return null;
  return candidate;
}
export function consumeCandidate(token: string) { candidates.delete(token); }
