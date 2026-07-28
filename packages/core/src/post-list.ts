import type { PostChannel, PostStatus } from "./types";

export const FINALIZED_POST_STATUSES = [
  "scheduled",
  "sent",
  "canceled",
] as const satisfies readonly PostStatus[];

export type FinalizedPostStatus = (typeof FINALIZED_POST_STATUSES)[number];

export interface PostScheduleSummary {
  destinationCount: number;
  earliestScheduledAt: string | null;
  latestScheduledAt: string | null;
}

export function isFinalizedPostStatus(
  value: unknown
): value is FinalizedPostStatus {
  return (
    typeof value === "string" &&
    FINALIZED_POST_STATUSES.some((status) => status === value)
  );
}

export function summarizePostSchedules(
  destinations: readonly Pick<PostChannel, "scheduled_at">[]
): PostScheduleSummary {
  let earliestScheduledAt: string | null = null;
  let latestScheduledAt: string | null = null;
  let earliestTimestamp = Number.POSITIVE_INFINITY;
  let latestTimestamp = Number.NEGATIVE_INFINITY;

  for (const destination of destinations) {
    if (!destination.scheduled_at) continue;

    const timestamp = Date.parse(destination.scheduled_at);
    if (Number.isNaN(timestamp)) continue;

    if (timestamp < earliestTimestamp) {
      earliestTimestamp = timestamp;
      earliestScheduledAt = destination.scheduled_at;
    }

    if (timestamp > latestTimestamp) {
      latestTimestamp = timestamp;
      latestScheduledAt = destination.scheduled_at;
    }
  }

  return {
    destinationCount: destinations.length,
    earliestScheduledAt,
    latestScheduledAt,
  };
}