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

export interface ScheduleWeekRange {
  startDate:string;endDate:string;startInclusive:string;endExclusive:string;previousWeek:string;nextWeek:string;days:string[];
}
export function getScheduleWeekRange(value:string,timezone:string):ScheduleWeekRange|null {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
  try{
    const day=Temporal.PlainDate.from(value),start=day.subtract({days:day.dayOfWeek%7}),end=start.add({days:7});
    return {startDate:start.toString(),endDate:end.subtract({days:1}).toString(),startInclusive:start.toPlainDateTime().toZonedDateTime(timezone).toInstant().toString(),
      endExclusive:end.toPlainDateTime().toZonedDateTime(timezone).toInstant().toString(),previousWeek:start.subtract({days:7}).toString(),nextWeek:end.toString(),days:Array.from({length:7},(_,i)=>start.add({days:i}).toString())};
  }catch{return null;}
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
