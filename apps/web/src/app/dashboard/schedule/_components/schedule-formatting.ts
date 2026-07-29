import type { ScheduleAgendaItem } from "@/lib/schedule/list-schedule";

export function formatScheduleMonth(month: string, timezone: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "long",
  }).format(new Date(Date.UTC(year, monthNumber - 1, 15, 12)));
}

export function scheduleDayKey(value: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

export function formatScheduleDate(value: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(value));
}

export function formatScheduleTime(value: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function groupScheduleItemsByDay(
  items: readonly ScheduleAgendaItem[],
  timezone: string
): Map<string, ScheduleAgendaItem[]> {
  const groups = new Map<string, ScheduleAgendaItem[]>();

  for (const item of items) {
    const key = scheduleDayKey(item.scheduledAt, timezone);
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }

  return groups;
}

export function formatScheduleCalendarDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "UTC",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}