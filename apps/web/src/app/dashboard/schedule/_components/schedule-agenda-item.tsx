import { buttonVariants } from "@popapost/ui";
import Link from "next/link";
import type { ScheduleAgendaItem as ScheduleAgendaItemModel } from "@/lib/schedule/list-schedule";
import { DeliveryStatusBadge } from "../../posts/_components/post-status-badge";
import { formatScheduleTime } from "./schedule-formatting";

function excerpt(value: string | null, maximumLength = 180): string {
  const normalized = value?.trim().replace(/\s+/g, " ") ?? "";
  if (!normalized) return "No caption available.";

  const characters = Array.from(normalized);
  return characters.length > maximumLength
    ? `${characters.slice(0, maximumLength).join("")}…`
    : normalized;
}

function destinationSummary(item: ScheduleAgendaItemModel): string {
  const count = item.destinations.length;
  const countLabel = item.destinationCountComplete
    ? `${count} ${count === 1 ? "group" : "groups"}`
    : `${count}+ groups`;
  const names = item.destinations.map((destination) => destination.name).join(", ");
  return names ? `${countLabel} · ${names}` : countLabel;
}

export function ScheduleAgendaItem({
  item,
  timezone,
  compact = false,
}: {
  item: ScheduleAgendaItemModel;
  timezone: string;
  compact?: boolean;
}) {
  const time = formatScheduleTime(item.scheduledAt, timezone);
  const title = item.title?.trim() || "Untitled post";

  return (
    <article
      className={
        compact
          ? "grid min-w-0 gap-3 py-3"
          : "grid min-w-0 gap-3 p-4 md:grid-cols-[7rem_minmax(0,1fr)_auto] md:items-center md:gap-5"
      }
    >
      <time
        dateTime={item.scheduledAt}
        className="text-sm font-semibold text-primary"
      >
        {time}
      </time>

      <div className="min-w-0">
        <h3 className="break-words text-sm font-semibold text-foreground">
          {title}
        </h3>
        {!compact ? (
          <p className="mt-1 break-words text-sm text-muted-foreground">
            {excerpt(item.caption)}
          </p>
        ) : null}
        <p className="mt-2 break-words text-xs text-muted-foreground">
          {item.senderLabel?`${item.senderLabel} · `:""}{destinationSummary(item)}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 md:justify-self-end">
        <DeliveryStatusBadge status={item.displayState} />
        {item.canEdit ? (
          <Link
            href={`/dashboard/posts/${item.postId}/edit`}
            className={buttonVariants({
              variant: "secondary",
              size: "small",
              className: "min-h-11 sm:min-h-7",
            })}
            aria-label={`Edit ${title}`}
          >
            Edit
          </Link>
        ) : null}
      </div>
    </article>
  );
}