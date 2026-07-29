import { getScheduleCalendarDays } from "@popapost/core";
import { buttonVariants } from "@popapost/ui";
import Link from "next/link";
import { listSchedule } from "@/lib/schedule/list-schedule";
import type { ScheduleView } from "./_components/schedule-controls";
import { ScheduleSection } from "./_components/schedule-section";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{
    month?: string | string[];
    view?: string | string[];
    day?: string | string[];
  }>;
}) {
  const parameters = await searchParams;
  const result = await listSchedule(parameters);
  const view: ScheduleView = parameters.view === "agenda" ? "agenda" : "calendar";
  const calendarDays = result.success
    ? getScheduleCalendarDays(result.value.monthRange.month)
    : null;
  const selectedDay =
    result.success &&
    typeof parameters.day === "string" &&
    calendarDays?.some(
      (day) => day.isCurrentMonth && day.date === parameters.day
    )
      ? parameters.day
      : undefined;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <header className="flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Publishing calendar
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Schedule</h1>
          <p className="text-sm text-muted-foreground">
            Review upcoming and completed WhatsApp deliveries.
          </p>
        </div>
        <Link
          href="/dashboard/posts/new"
          className={buttonVariants({ className: "min-h-11 sm:min-h-9" })}
        >
          Create post
        </Link>
      </header>

      <ScheduleSection result={result} view={view} selectedDay={selectedDay} />
    </div>
  );
}
