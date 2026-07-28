"use client";

import { useState, useTransition } from "react";
import { Button } from "@popapost/ui";
import { useRouter } from "next/navigation";
import { setChannelSelectedAction } from "./actions";

export function RemoveGroupButton({ channelId, channelName }: { channelId: string; channelName: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function removeGroup() {
    setError(undefined);
    startTransition(async () => {
      const result = await setChannelSelectedAction(channelId, false);
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="small"
        disabled={isPending}
        onClick={removeGroup}
        aria-label={`Remove ${channelName} from publishing channels`}
      >
        {isPending ? "Removing…" : "Remove"}
      </Button>
      {error ? <p className="max-w-48 text-right text-xs text-destructive" role="alert">{error}</p> : null}
    </div>
  );
}
