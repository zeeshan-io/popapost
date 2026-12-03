/** Supported organization privileges. Never derive these from user-editable metadata. */
export function organizationCapabilities(role: unknown) {
  return {
    canPublish: role === "owner" || role === "admin" || role === "developer",
    canManageTeam: role === "owner" || role === "admin" || role === "developer",
    canManageConnections: role === "owner" || role === "developer",
  };
}

export function normalizeInvitationEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function isInvitationToken(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}
