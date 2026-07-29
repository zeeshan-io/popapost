"use client";

import { getScheduleCalendarDays } from "@popapost/core";
import { MonthCalendar, cn } from "@popapost/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type {
  ScheduleAgenda as ScheduleAgendaModel,
  ScheduleAgendaItem,
} from "@/lib/schedule/list-schedule";
import { getDeliveryStatusPresentation } from "../../posts/_components/post-status-badge";
import { ScheduleAgendaItem as AgendaItem } from "./schedule-agenda-item";
import {
  formatScheduleCalendarDate,
  formatScheduleDate,
  formatScheduleMonth,
  formatScheduleTime,
  groupScheduleItemsByDay,
} from "./schedule-formatting";

const STATUS_DOT_CLASS: Record<ScheduleAgendaItem["displayState"], string> = {
  scheduled: "bg-status-scheduled-text",
  sending: "bg-status-claimed-text",
  sent: "bg-status-delivered-text",
  attention_required: "bg-status-failed-text",
  canceled: "bg-muted-foreground",
};

const STATUS_PRIORITY: Record<ScheduleAgendaItem["displayState"], number> = {
  attention_required: 0,
  sending: 1,
  scheduled: 2,
  sent: 3,
  canceled: 4,
};

function calendarItems(items: readonly ScheduleAgendaItem[]) {
  return [...items].sort(
    (left, right) =>
      STATUS_PRIORITY[left.displayState] - STATUS_PRIORITY[right.displayState] ||
      left.scheduledAt.localeCompare(right.scheduledAt)
  );
}

function statusSummary(items: readonly ScheduleAgendaItem[]): string {
  const counts = new Map<ScheduleAgendaItem["displayState"], number>();
  for (const item of items) {
    counts.set(item.displayState, (counts.get(item.displayState) ?? 0) + 1);
  }

  return [...counts.entries()]
    .sort(([left], [right]) => STATUS_PRIORITY[left] - STATUS_PRIORITY[right])
    .map(([status, count]) => {
      const label = getDeliveryStatusPresentation(status).label.toLowerCase();
      return `${count} ${label}`;
    })
    .join(", ");
}

function CalendarDayContent({
  items,
  timezone,
}: {
  items: readonly ScheduleAgendaItem[];
  timezone: string;
}) {
  if (items.length === 0) return null;
  const orderedItems = calendarItems(items);
  const visibleStatuses = [
    ...new Set(orderedItems.map((item) => item.displayState)),
  ].slice(0, 2);
  const visibleItems = orderedItems.slice(0, 2);

  return (
    <>
      <span
        className="flex h-[15px] items-center justify-center gap-1 md:hidden"
        aria-hidden="true"
      >
        <span className="flex min-w-5 items-center justify-center rounded-sm bg-muted px-1 text-[10px] font-semibold text-muted-foreground">
          {items.length}
        </span>
        <span className="flex shrink-0 gap-0.5">
          {visibleStatuses.map((status) => (
            <span
              key={status}
              className={cn("size-1.5 rounded-full", STATUS_DOT_CLASS[status])}
            />
          ))}
        </span>
      </span>
      <div className="hidden min-w-0 space-y-1 md:block" aria-hidden="true">
        {visibleItems.map((item) => {
          const presentation = getDeliveryStatusPresentation(item.displayState);

          return (
            <div
              key={item.key}
              className={cn(
                "min-w-0 rounded-sm px-1.5 py-1 ring-1 ring-inset ring-current",
                presentation.className
              )}
            >
              <span className="block truncate text-[10px] font-semibold leading-3">
                {presentation.label} · {formatScheduleTime(item.scheduledAt, timezone)}
              </span>
              <span className="block truncate text-[11px] font-medium leading-3">
                {item.title?.trim() || "Untitled post"}
              </span>
            </div>
          );
        })}
        {items.length > 2 ? (
          <p className="px-1 text-[11px] font-semibold text-muted-foreground">
            +{items.length - 2} more
          </p>
        ) : null}
      </div>
    </>
  );
}

export function ScheduleCalendar({
  agenda,
  selectedDay,
}: {
  agenda: ScheduleAgendaModel;
  selectedDay?: string;
}) {
  const router = useRouter();
  const days = getScheduleCalendarDays(agenda.monthRange.month) ?? [];
  const itemsByDay = groupScheduleItemsByDay(agenda.items, agenda.timezone);
  const firstScheduledDate = itemsByDay.keys().next().value as string | undefined;
  const initialDate =
    selectedDay ??
    (agenda.todayDate?.startsWith(`${agenda.monthRange.month}-`) === true
      ? agenda.todayDate
      : firstScheduledDate ?? `${agenda.monthRange.month}-01`);
  const [selectedDate, setSelectedDate] = useState(initialDate);
  useEffect(() => setSelectedDate(initialDate), [initialDate]);
  const selectedItems = itemsByDay.get(selectedDate) ?? [];
  const selectedDateLabel = formatScheduleCalendarDate(selectedDate);
  const monthLabel = formatScheduleMonth(
    agenda.monthRange.month,
    agenda.timezone
  );

  function selectDay(date: string) {
    setSelectedDate(date);
    const parameters = new URLSearchParams({
      view: "calendar",
      month: agenda.monthRange.month,
      day: date,
    });
    router.replace(`/dashboard/schedule?${parameters.toString()}`, {
      scroll: false,
    });
  }

  return (
    <div className="space-y-5">
      <MonthCalendar
        days={days}
        calendarLabel={`${monthLabel} calendar`}
        selectedDate={selectedDate}
        todayDate={agenda.todayDate ?? undefined}
        onSelectDay={(day) => selectDay(day.date)}
        getDayAriaLabel={(day) => {
          const items = itemsByDay.get(day.date) ?? [];
          const count = items.length;
          const countLabel = `${count} ${count === 1 ? "post" : "posts"}`;
          const statuses = statusSummary(items);
          return `${formatScheduleCalendarDate(day.date)}, ${countLabel}${statuses ? `: ${statuses}` : ""}`;
        }}
        renderDayContent={(day) => (
          <CalendarDayContent
            items={itemsByDay.get(day.date) ?? []}
            timezone={agenda.timezone}
          />
        )}
      />

      <section
        aria-labelledby="selected-schedule-day"
        className="rounded-md border bg-card p-4 md:hidden"
      >
        <h2 id="selected-schedule-day" className="text-base font-semibold">
          {selectedDateLabel}
        </h2>
        {selectedItems.length > 0 ? (
          <div className="mt-2 divide-y">
            {selectedItems.map((item) => (
              <AgendaItem
                key={item.key}
                item={item}
                timezone={agenda.timezone}
                compact
              />
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            No posts are scheduled for this day.
          </p>
        )}
      </section>
    </div>
  );
}