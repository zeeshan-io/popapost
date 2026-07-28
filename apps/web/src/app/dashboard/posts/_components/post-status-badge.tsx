import { cn } from "@popapost/ui";
import type { DeliveryAggregate } from "@popapost/core";

const DELIVERY_PRESENTATION: Record<
  DeliveryAggregate | "canceled",
  { label: string; className: string }
> = {
  scheduled: {
    label: "Scheduled",
    className: "bg-status-scheduled-bg text-status-scheduled-text",
  },
  sending: {
    label: "Sending",
    className: "bg-status-claimed-bg text-status-claimed-text",
  },
  sent: {
    label: "Sent",
    className: "bg-status-delivered-bg text-status-delivered-text",
  },
  attention_required: {
    label: "Attention required",
    className: "bg-status-failed-bg text-status-failed-text",
  },
  canceled: {
    label: "Canceled",
    className: "bg-muted text-muted-foreground",
  },
};

export function DeliveryStatusBadge({
  status,
}: {
  status: DeliveryAggregate | "canceled";
}) {
  const presentation = DELIVERY_PRESENTATION[status];

  return (
    <span
      className={cn(
        "inline-flex w-fit items-center rounded-sm px-2 py-1 text-xs font-medium",
        presentation.className
      )}
      aria-label={`Delivery status: ${presentation.label}`}
    >
      {presentation.label}
    </span>
  );
}
