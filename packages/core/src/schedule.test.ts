import { describe, expect, it } from "vitest";
import {
  getScheduleCalendarDays,
  getScheduleDateForInstant,
  getScheduleMonthForInstant,
  getScheduleMonthRange,
} from "./schedule";

describe("getScheduleMonthRange", () => {
  it("returns half-open UTC boundaries for an organization-local month", () => {
    expect(getScheduleMonthRange("2026-07", "America/Toronto")).toEqual({
      month: "2026-07",
      startInclusive: "2026-07-01T04:00:00Z",
      endExclusive: "2026-08-01T04:00:00Z",
      previousMonth: "2026-06",
      nextMonth: "2026-08",
    });
  });

  it("accounts for daylight-saving changes within a month", () => {
    expect(getScheduleMonthRange("2026-03", "America/Toronto")).toMatchObject({
      startInclusive: "2026-03-01T05:00:00Z",
      endExclusive: "2026-04-01T04:00:00Z",
    });
  });

  it("handles leap years and year transitions", () => {
    expect(getScheduleMonthRange("2024-02", "UTC")).toMatchObject({
      startInclusive: "2024-02-01T00:00:00Z",
      endExclusive: "2024-03-01T00:00:00Z",
    });
    expect(getScheduleMonthRange("2026-12", "UTC")).toMatchObject({
      previousMonth: "2026-11",
      nextMonth: "2027-01",
    });
  });

  it.each([
    "2026-7",
    "2026-00",
    "2026-13",
    "26-07",
    "2026-07-extra",
    "",
  ])("rejects invalid month value %s", (value) => {
    expect(getScheduleMonthRange(value, "America/Toronto")).toBeNull();
  });

  it("rejects an invalid timezone", () => {
    expect(getScheduleMonthRange("2026-07", "Not/A_Timezone")).toBeNull();
  });
});

describe("getScheduleMonthForInstant", () => {
  it("uses the organization-local month at an instant boundary", () => {
    expect(
      getScheduleMonthForInstant("2026-08-01T03:59:59Z", "America/Toronto")
    ).toBe("2026-07");
    expect(
      getScheduleMonthForInstant("2026-08-01T04:00:00Z", "America/Toronto")
    ).toBe("2026-08");
  });

  it("rejects invalid instants and timezones", () => {
    expect(getScheduleMonthForInstant("not-an-instant", "UTC")).toBeNull();
    expect(
      getScheduleMonthForInstant("2026-07-01T00:00:00Z", "Not/A_Timezone")
    ).toBeNull();
  });
});

describe("getScheduleCalendarDays", () => {
  it("returns a stable Sunday-first six-week grid", () => {
    const days = getScheduleCalendarDays("2026-07");

    expect(days).toHaveLength(42);
    expect(days?.[0]).toEqual({
      date: "2026-06-28",
      dayOfMonth: 28,
      isCurrentMonth: false,
    });
    expect(days?.at(-1)).toEqual({
      date: "2026-08-08",
      dayOfMonth: 8,
      isCurrentMonth: false,
    });
  });

  it("marks every current-month day without including adjacent padding", () => {
    const currentMonthDays = getScheduleCalendarDays("2024-02")?.filter(
      (day) => day.isCurrentMonth
    );

    expect(currentMonthDays).toHaveLength(29);
    expect(currentMonthDays?.[0]?.date).toBe("2024-02-01");
    expect(currentMonthDays?.at(-1)?.date).toBe("2024-02-29");
  });

  it("starts on the first of the month when that date is Sunday", () => {
    expect(getScheduleCalendarDays("2026-11")?.[0]).toMatchObject({
      date: "2026-11-01",
      isCurrentMonth: true,
    });
  });

  it.each(["2026-7", "2026-00", "2026-13", "invalid", ""])(
    "rejects invalid calendar month %s",
    (value) => {
      expect(getScheduleCalendarDays(value)).toBeNull();
    }
  );
});

describe("getScheduleDateForInstant", () => {
  it("returns the organization-local date across a UTC date boundary", () => {
    expect(
      getScheduleDateForInstant("2026-07-29T03:59:59Z", "America/Toronto")
    ).toBe("2026-07-28");
    expect(
      getScheduleDateForInstant("2026-07-29T04:00:00Z", "America/Toronto")
    ).toBe("2026-07-29");
  });

  it("rejects invalid instants and timezones", () => {
    expect(getScheduleDateForInstant("not-an-instant", "UTC")).toBeNull();
    expect(
      getScheduleDateForInstant("2026-07-29T04:00:00Z", "Not/A_Timezone")
    ).toBeNull();
  });
});