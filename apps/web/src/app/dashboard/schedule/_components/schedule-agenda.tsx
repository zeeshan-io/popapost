import type {
  ScheduleAgenda as ScheduleAgendaModel,
  ScheduleAgendaItem,
} from "@/lib/schedule/list-schedule";
import { ScheduleAgendaItem as AgendaItem } from "./schedule-agenda-item";
import {
  formatScheduleDate,
  groupScheduleItemsByDay,
} from "./schedule-formatting";

function groupItems(
  items: ScheduleAgendaItem[],
  timezone: string
): Array<{ key: string; label: string; items: ScheduleAgendaItem[] }> {
  const groups = groupScheduleItemsByDay(items, timezone);

  return [...groups.entries()].map(([key, groupedItems]) => ({
    key,
    label: formatScheduleDate(groupedItems[0].scheduledAt, timezone),
    items: groupedItems,
  }));
}

export function ScheduleAgenda({ agenda }: { agenda: ScheduleAgendaModel }) {
  const groups = groupItems(agenda.items, agenda.timezone);

  return (
    <section aria-labelledby="schedule-month-heading">
      <div className="space-y-5">
        {groups.map((group) => (
          <section key={group.key} aria-labelledby={`schedule-day-${group.key}`}>
            <h2
              id={`schedule-day-${group.key}`}
              className="mb-2 text-base font-semibold text-foreground"
            >
              {group.label}
            </h2>
            <div className="divide-y overflow-hidden rounded-md border bg-card">
              {group.items.map((item) => (
                <AgendaItem key={item.key} item={item} timezone={agenda.timezone} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}