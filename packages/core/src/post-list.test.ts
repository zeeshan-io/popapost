import { describe, expect, it } from "vitest";
import {
  FINALIZED_POST_STATUSES,
  isFinalizedPostStatus,
  summarizePostSchedules,
} from "./post-list";

describe("isFinalizedPostStatus", () => {
  it.each(FINALIZED_POST_STATUSES)("accepts %s", (status) => {
    expect(isFinalizedPostStatus(status)).toBe(true);
  });

  it.each(["draft", "delivered", "", undefined, null])(
    "rejects non-list value %s",
    (status) => {
      expect(isFinalizedPostStatus(status)).toBe(false);
    }
  );
});

describe("summarizePostSchedules", () => {
  it("returns an empty summary for no destinations", () => {
    expect(summarizePostSchedules([])).toEqual({
      destinationCount: 0,
      earliestScheduledAt: null,
      latestScheduledAt: null,
    });
  });

  it("uses one instant as both ends of the summary", () => {
    const scheduledAt = "2026-07-29T16:00:00Z";

    expect(summarizePostSchedules([{ scheduled_at: scheduledAt }])).toEqual({
      destinationCount: 1,
      earliestScheduledAt: scheduledAt,
      latestScheduledAt: scheduledAt,
    });
  });

  it("keeps equal instants as one schedule", () => {
    const scheduledAt = "2026-07-29T16:00:00Z";

    expect(
      summarizePostSchedules([
        { scheduled_at: scheduledAt },
        { scheduled_at: scheduledAt },
      ])
    ).toEqual({
      destinationCount: 2,
      earliestScheduledAt: scheduledAt,
      latestScheduledAt: scheduledAt,
    });
  });

  it("finds the earliest and latest instants without sorting input", () => {
    expect(
      summarizePostSchedules([
        { scheduled_at: "2026-07-31T16:00:00Z" },
        { scheduled_at: "2026-07-29T16:00:00Z" },
        { scheduled_at: "2026-07-30T16:00:00Z" },
      ])
    ).toEqual({
      destinationCount: 3,
      earliestScheduledAt: "2026-07-29T16:00:00Z",
      latestScheduledAt: "2026-07-31T16:00:00Z",
    });
  });

  it("counts destinations while ignoring missing or malformed schedules", () => {
    expect(
      summarizePostSchedules([
        { scheduled_at: null },
        { scheduled_at: "not-an-instant" },
      ])
    ).toEqual({
      destinationCount: 2,
      earliestScheduledAt: null,
      latestScheduledAt: null,
    });
  });

  it("does not mutate destination order", () => {
    const destinations = [
      { scheduled_at: "2026-07-31T16:00:00Z" },
      { scheduled_at: "2026-07-29T16:00:00Z" },
    ];
    const original = structuredClone(destinations);

    summarizePostSchedules(destinations);

    expect(destinations).toEqual(original);
  });
});