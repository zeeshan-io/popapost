import { describe, expect, it } from "vitest";
import { isInvitationToken, normalizeInvitationEmail, organizationCapabilities } from "./authorization";

describe("organization privileges", () => {
  it("allows admins to invite but reserves connections for owners and support developers", () => {
    expect(organizationCapabilities("owner")).toEqual({ canPublish: true, canManageTeam: true, canManageConnections: true });
    expect(organizationCapabilities("admin")).toEqual({ canPublish: true, canManageTeam: true, canManageConnections: false });
    expect(organizationCapabilities("developer")).toEqual({ canPublish: true, canManageTeam: true, canManageConnections: true });
    for (const role of ["member", null, undefined, "OWNER", {}, "director"]) {
      expect(organizationCapabilities(role)).toEqual({ canPublish: false, canManageTeam: false, canManageConnections: false });
    }
  });
  it("normalizes invitations without guessing or rewriting addresses", () => {
    expect(normalizeInvitationEmail("  Admin+weekly@Example.org  ")).toBe("admin+weekly@example.org");
    for (const email of [null, {}, "a", "a@", "a@b", "a b@c.org", "a@b@c.org", "x".repeat(255) + "@example.org"]) {
      expect(normalizeInvitationEmail(email)).toBeNull();
    }
    expect(isInvitationToken("a".repeat(64))).toBe(true);
    expect(isInvitationToken("a".repeat(63))).toBe(false);
    expect(isInvitationToken("Z".repeat(64))).toBe(false);
  });
});
