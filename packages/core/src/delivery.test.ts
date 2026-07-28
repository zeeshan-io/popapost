import { describe, expect, it } from "vitest";
import {
  canRetry,
  canTransition,
  isTerminal,
  retryDelaySeconds,
  summarizeDeliveryAggregate,
  transition,
} from "./delivery";

describe("delivery transitions", () => {
  it.each([
    ["scheduled", "claimed"],
    ["claimed", "submitted"],
    ["claimed", "failed"],
    ["submitted", "delivered"],
    ["failed", "scheduled"],
  ] as const)("allows %s to %s", (from, to) => {
    expect(canTransition(from, to)).toBe(true);
    expect(transition(from, to)).toBe(to);
  });

  it.each([
    ["scheduled", "delivered"],
    ["scheduled", "failed"],
    ["submitted", "failed"],
    ["delivered", "scheduled"],
  ] as const)("rejects %s to %s", (from, to) => {
    expect(canTransition(from, to)).toBe(false);
    expect(() => transition(from, to)).toThrow("Invalid delivery transition");
  });

  it("treats only delivered as terminal", () => {
    expect(isTerminal("delivered")).toBe(true);
    expect(isTerminal("submitted")).toBe(false);
    expect(isTerminal("failed")).toBe(false);
  });
});

describe("delivery retries", () => {
  it("retries only a proven pre-submit failure below the attempt cap", () => {
    expect(canRetry("failed", "retryable_pre_submit", 1)).toBe(true);
    expect(canRetry("failed", "retryable_pre_submit", 3)).toBe(false);
    expect(canRetry("failed", "terminal_pre_submit", 1)).toBe(false);
    expect(canRetry("failed", "ambiguous_post_dispatch", 1)).toBe(false);
    expect(canRetry("submitted", "retryable_pre_submit", 1)).toBe(false);
  });

  it("uses capped exponential retry delays", () => {
    expect(retryDelaySeconds(1)).toBe(30);
    expect(retryDelaySeconds(2)).toBe(60);
    expect(retryDelaySeconds(6)).toBe(900);
    expect(retryDelaySeconds(20)).toBe(900);
    expect(() => retryDelaySeconds(0)).toThrow("positive integer");
  });
});

describe("delivery aggregate", () => {
  it("summarizes publication delivery progress", () => {
    expect(summarizeDeliveryAggregate([])).toBe("scheduled");
    expect(summarizeDeliveryAggregate(["scheduled", "scheduled"])).toBe(
      "scheduled"
    );
    expect(summarizeDeliveryAggregate(["claimed", "scheduled"])).toBe(
      "sending"
    );
    expect(summarizeDeliveryAggregate(["submitted", "delivered"])).toBe(
      "sent"
    );
    expect(summarizeDeliveryAggregate(["claimed", "submitted"])).toBe(
      "sending"
    );
    expect(summarizeDeliveryAggregate(["delivered", "delivered"])).toBe(
      "sent"
    );
    expect(summarizeDeliveryAggregate(["delivered", "failed"])).toBe(
      "attention_required"
    );
  });
});