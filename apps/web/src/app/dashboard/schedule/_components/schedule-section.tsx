import { Alert, buttonVariants } from "@popapost/ui";
import Link from "next/link";
import type { ListScheduleResult } from "@/lib/schedule/list-schedule";
import { ScheduleWeek } from "./schedule-week";
import { ScheduleAgenda } from "./schedule-agenda";
import { ScheduleCalendar } from "./schedule-calendar";
import { ScheduleControls, type ScheduleView } from "./schedule-controls";

export function ScheduleSection({
  result,
  view,
  selectedDay,
}: {
  result: ListScheduleResult;
  view: ScheduleView;
  selectedDay?: string;
}) {
  if (!result.success) {
    return (
      <section aria-labelledby="schedule-error-heading">
        <Alert tone="error">
          <h2 id="schedule-error-heading" className="font-semibold">
            Schedule could not be loaded
          </h2>
          <p className="mt-1">Refresh the page or return to the current month.</p>
        </Alert>
        <Link
          href="/dashboard/schedule"
          className={buttonVariants({
            variant: "secondary",
            className: "mt-3 min-h-11 sm:min-h-9",
          })}
        >
          Return to current month
        </Link>
      </section>
    );
  }

  const agenda = result.value;

  return (
    <div className="space-y-5">
      {agenda.normalizedInvalidMonth ? (
        <Alert tone="info">
          The requested month was invalid, so the current month is shown instead.
        </Alert>
      ) : null}
      <ScheduleControls agenda={agenda} view={view} selectedDay={selectedDay} />
      {agenda.isPartial ? (
        <div
          role="status"
          className="rounded-md border border-status-scheduled-text bg-status-scheduled-bg px-4 py-3 text-sm text-status-scheduled-text"
        >
          Showing the first {agenda.loadedDestinationCount} of{" "}
          {agenda.totalDestinationCount} scheduled destinations this month.
          Counts ending in + are incomplete.
        </div>
      ) : null}
      {view === "week" ? <ScheduleWeek agenda={agenda} selectedDay={selectedDay}/> : view === "calendar" ? (
        <ScheduleCalendar
          agenda={agenda}
          selectedDay={selectedDay}
        />
      ) : agenda.items.length > 0 ? (
        <ScheduleAgenda agenda={agenda} />
      ) : (
        <section className="flex min-h-64 items-center justify-center rounded-md border bg-card p-6">
          <div className="max-w-sm text-left">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Open month
            </p>
            <h2 className="mt-2 text-base font-semibold">Nothing is scheduled here</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Plan content or use the month controls to review another part of the schedule.
            </p>
            <Link
              href="/dashboard/content/new"
              className={buttonVariants({ className: "mt-4 min-h-11 sm:min-h-9" })}
            >
              Add content
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}