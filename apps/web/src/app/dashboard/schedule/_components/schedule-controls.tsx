import { buttonVariants, cn } from "@popapost/ui";
import Link from "next/link";
import type { ScheduleAgenda } from "@/lib/schedule/list-schedule";
import { formatScheduleMonth } from "./schedule-formatting";

export type ScheduleView = "calendar" | "agenda";

function scheduleHref(view: ScheduleView, month?: string, day?: string): string {
  const parameters = new URLSearchParams({ view });
  if (month) parameters.set("month", month);
  if (day) parameters.set("day", day);
  return `/dashboard/schedule?${parameters.toString()}`;
}

export function ScheduleControls({
  agenda,
  view,
  selectedDay,
}: {
  agenda: ScheduleAgenda;
  view: ScheduleView;
  selectedDay?: string;
}) {
  const month = formatScheduleMonth(agenda.monthRange.month, agenda.timezone);

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 id="schedule-month-heading" className="text-xl font-semibold">
          {month}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Times shown in {agenda.timezone}
        </p>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <nav
          aria-label="Schedule view"
          className="grid min-h-11 grid-cols-2 rounded-md border bg-card p-1 sm:min-h-9"
        >
          {(["calendar", "agenda"] as const).map((option) => {
            const label = option === "calendar" ? "Calendar" : "Agenda";
            const isCurrent = option === view;

            return (
              <Link
                key={option}
                href={scheduleHref(option, agenda.monthRange.month, selectedDay)}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "flex min-h-9 items-center justify-center rounded-sm px-4 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  isCurrent
                    ? "bg-primary-soft text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <nav aria-label="Schedule month" className="grid grid-cols-3 gap-2">
          <Link
            rel="prev"
            href={scheduleHref(view, agenda.monthRange.previousMonth)}
            aria-label={`Previous month (${agenda.monthRange.previousMonth})`}
            className={buttonVariants({
              variant: "secondary",
              className: "min-h-11 px-3 sm:min-h-9",
            })}
          >
            Previous
          </Link>
          <Link
            href={scheduleHref(view)}
            aria-label="Current month"
            className={buttonVariants({
              variant: "secondary",
              className: "min-h-11 px-3 sm:min-h-9",
            })}
          >
            Today
          </Link>
          <Link
            rel="next"
            href={scheduleHref(view, agenda.monthRange.nextMonth)}
            aria-label={`Next month (${agenda.monthRange.nextMonth})`}
            className={buttonVariants({
              variant: "secondary",
              className: "min-h-11 px-3 sm:min-h-9",
            })}
          >
            Next
          </Link>
        </nav>
      </div>
    </div>
  );
}