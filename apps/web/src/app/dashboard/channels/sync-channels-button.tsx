"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { Button } from "@popapost/ui";
import { syncChannelsAction } from "./actions";

interface SyncState {
  error?: string;
  success?: string;
}

const initialState: SyncState = {};

export function SyncChannelsButton() {
  const router = useRouter();
  const [state, action, pending] = useActionState(
    async (_previousState: SyncState) => {
      const result = await syncChannelsAction();
      if (result.success) {
        router.refresh();
      }
      return result;
    },
    initialState
  );

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <form action={action}>
        <Button
          type="submit"
          disabled={pending}
          variant="ghost"
          size="small"
          className="min-h-11 px-0 hover:bg-transparent hover:text-primary sm:min-h-7 sm:px-3 sm:hover:bg-muted"
        >
          {pending ? "Refreshing…" : "Refresh groups"}
        </Button>
      </form>
      <p
        aria-live="polite"
        className={`max-w-xs text-left text-xs sm:text-right ${
          state.error ? "text-destructive" : "text-muted-foreground"
        }`}
      >
        {state.error ?? state.success}
      </p>
    </div>
  );
}
