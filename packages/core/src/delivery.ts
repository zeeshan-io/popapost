import type { DeliveryStatus } from "./types";

const VALID_TRANSITIONS: Record<DeliveryStatus, readonly DeliveryStatus[]> = {
  scheduled: ["claimed"],
  claimed: ["submitted", "failed"],
  submitted: ["delivered"],
  delivered: [],
  failed: ["scheduled"],
};

export type DeliveryFailureClass =
  | "retryable_pre_submit"
  | "terminal_pre_submit"
  | "ambiguous_post_dispatch";

export type DeliveryAggregate =
  | "scheduled"
  | "sending"
  | "sent"
  | "attention_required";

export const DEFAULT_MAX_DELIVERY_ATTEMPTS = 3;
export const DELIVERY_RETRY_BASE_SECONDS = 30;
export const DELIVERY_RETRY_MAX_SECONDS = 15 * 60;

export function canTransition(
  from: DeliveryStatus,
  to: DeliveryStatus
): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export function transition(
  from: DeliveryStatus,
  to: DeliveryStatus
): DeliveryStatus {
  if (!canTransition(from, to)) {
    throw new Error(
      `Invalid delivery transition: ${from} → ${to}. ` +
        `Valid targets from ${from}: [${VALID_TRANSITIONS[from].join(", ")}]`
    );
  }
  return to;
}

export function isTerminal(status: DeliveryStatus): boolean {
  return status === "delivered";
}

export function canRetry(
  status: DeliveryStatus,
  failureClass: DeliveryFailureClass | null,
  attemptCount: number,
  maxAttempts: number = DEFAULT_MAX_DELIVERY_ATTEMPTS
): boolean {
  return (
    status === "failed" &&
    failureClass === "retryable_pre_submit" &&
    Number.isInteger(attemptCount) &&
    attemptCount >= 1 &&
    attemptCount < maxAttempts
  );
}

export function retryDelaySeconds(attemptCount: number): number {
  if (!Number.isInteger(attemptCount) || attemptCount < 1) {
    throw new Error("Attempt count must be a positive integer");
  }

  return Math.min(
    DELIVERY_RETRY_BASE_SECONDS * 2 ** (attemptCount - 1),
    DELIVERY_RETRY_MAX_SECONDS
  );
}

export function summarizeDeliveryAggregate(
  statuses: readonly DeliveryStatus[]
): DeliveryAggregate {
  if (statuses.length === 0 || statuses.every((status) => status === "scheduled")) {
    return "scheduled";
  }

  if (
    statuses.every(
      (status) => status === "submitted" || status === "delivered"
    )
  ) {
    return "sent";
  }

  if (statuses.some((status) => status === "failed")) {
    return "attention_required";
  }

  return "sending";
}
