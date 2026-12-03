import { expect,it } from "vitest";
import { normalizeConnectionLabel } from "./whatsapp-connections";
import { toScheduledInstant } from "./validation";
it("keeps phone numbers and provider IDs out of connection labels",()=>{
  expect(normalizeConnectionLabel(" Main announcements ")).toBe("Main announcements");
  for(const label of [null,"A","1234567890","Main +1 (555) 123-4567","12345@c.us","x".repeat(81)])expect(normalizeConnectionLabel(label)).toBeNull();
});
it("rejects skipped/repeated Toronto times when recovering held work",()=>{
  expect(toScheduledInstant("2027-01-15T12:00","America/Toronto")).toBe("2027-01-15T17:00:00Z");
  expect(toScheduledInstant("2026-11-01T01:30","America/Toronto")).toBeNull();
  expect(toScheduledInstant("2026-03-08T02:30","America/Toronto")).toBeNull();
});
