import { Temporal } from "@js-temporal/polyfill";

const SCHEDULE_MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

export interface ScheduleMonthRange {
  month: string;
  startInclusive: string;
  endExclusive: string;
  previousMonth: string;
  nextMonth: string;
}

export interface ScheduleCalendarDay {
  date: string;
  dayOfMonth: number;
  isCurrentMonth: boolean;
}

function formatMonth(month: Temporal.PlainYearMonth): string {
  return `${month.year.toString().padStart(4, "0")}-${month.month
    .toString()
    .padStart(2, "0")}`;
}

export function getScheduleMonthRange(
  value: string,
  timezone: string
): ScheduleMonthRange | null {
  if (!SCHEDULE_MONTH_PATTERN.test(value)) return null;

  try {
    const month = Temporal.PlainYearMonth.from(value);
    const nextMonth = month.add({ months: 1 });
    const startInclusive = month
      .toPlainDate({ day: 1 })
      .toPlainDateTime()
      .toZonedDateTime(timezone)
      .toInstant()
      .toString();
    const endExclusive = nextMonth
      .toPlainDate({ day: 1 })
      .toPlainDateTime()
      .toZonedDateTime(timezone)
      .toInstant()
      .toString();

    return {
      month: formatMonth(month),
      startInclusive,
      endExclusive,
      previousMonth: formatMonth(month.subtract({ months: 1 })),
      nextMonth: formatMonth(nextMonth),
    };
  } catch {
    return null;
  }
}

export function getScheduleMonthForInstant(
  instant: string,
  timezone: string
): string | null {
  try {
    const zonedDateTime = Temporal.Instant.from(instant).toZonedDateTimeISO(timezone);

    return `${zonedDateTime.year.toString().padStart(4, "0")}-${zonedDateTime.month
      .toString()
      .padStart(2, "0")}`;
  } catch {
    return null;
  }
}

export function getScheduleDateForInstant(
  instant: string,
  timezone: string
): string | null {
  try {
    return Temporal.Instant.from(instant)
      .toZonedDateTimeISO(timezone)
      .toPlainDate()
      .toString();
  } catch {
    return null;
  }
}

export function getScheduleCalendarDays(
  value: string
): ScheduleCalendarDay[] | null {
  if (!SCHEDULE_MONTH_PATTERN.test(value)) return null;

  try {
    const month = Temporal.PlainYearMonth.from(value);
    const firstDay = month.toPlainDate({ day: 1 });
    const firstVisibleDay = firstDay.subtract({ days: firstDay.dayOfWeek % 7 });

    return Array.from({ length: 42 }, (_, index) => {
      const date = firstVisibleDay.add({ days: index });

      return {
        date: date.toString(),
        dayOfMonth: date.day,
        isCurrentMonth: date.year === month.year && date.month === month.month,
      };
    });
  } catch {
    return null;
  }
}