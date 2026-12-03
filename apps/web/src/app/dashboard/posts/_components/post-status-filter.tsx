import { buttonVariants, cn } from "@popapost/ui";
import type { FinalizedPostStatus } from "@popapost/core";
import Link from "next/link";

const FILTERS: Array<{
  label: string;
  status: FinalizedPostStatus | null;
}> = [
  { label: "All", status: null },
  { label: "Scheduled", status: "scheduled" },
  { label: "Sent", status: "sent" },
  { label: "Canceled", status: "canceled" },
];

export function PostStatusFilter({
  currentStatus,
}: {
  currentStatus: FinalizedPostStatus | null;
}) {
  return (
    <nav aria-label="Post status filters" className="overflow-x-auto pb-1">
      <ul className="flex min-w-max gap-2">
        {FILTERS.map((filter) => {
          const current = currentStatus === filter.status;
          const href = filter.status
            ? `/dashboard/history?status=${filter.status}`
            : "/dashboard/history";

          return (
            <li key={filter.label}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  buttonVariants({
                    variant: current ? "primary" : "secondary",
                    className: "min-h-11 sm:min-h-9",
                  })
                )}
              >
                {filter.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
