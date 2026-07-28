"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
} from "@popapost/ui";
import { useRouter } from "next/navigation";
import { setChannelSelectedAction } from "./actions";
import { SyncChannelsButton } from "./sync-channels-button";

export interface DiscoverableChannel {
  id: string;
  name: string;
  participantCount: number | null;
}

export function AddGroupDialog({ groups }: { groups: DiscoverableChannel[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string }>();
  const [pendingId, setPendingId] = useState<string>();
  const [isPending, startTransition] = useTransition();
  const filteredGroups = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return normalized
      ? groups.filter((group) => group.name.toLocaleLowerCase().includes(normalized))
      : groups;
  }, [groups, query]);

  function addGroup(group: DiscoverableChannel) {
    setPendingId(group.id);
    setMessage(undefined);
    startTransition(async () => {
      const result = await setChannelSelectedAction(group.id, true);
      setPendingId(undefined);
      if (result.error) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      setMessage({ tone: "success", text: `${group.name} was added.` });
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          className="min-h-11 w-full sm:min-h-9 sm:w-auto"
        >
          Add group
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a WhatsApp group</DialogTitle>
          <DialogDescription>
            Search the groups discovered from your connected WhatsApp account. Only groups you add become publishing destinations.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-5">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search groups"
            aria-label="Search discovered WhatsApp groups"
            autoFocus
          />
        </div>

        {message ? <Alert className="mt-3" tone={message.tone}>{message.text}</Alert> : null}

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto rounded-md border" aria-live="polite">
          {filteredGroups.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              {groups.length === 0
                ? "No available groups. Sync WhatsApp groups to refresh discovery."
                : "No groups match your search."}
            </div>
          ) : (
            <ul className="divide-y">
              {filteredGroups.map((group) => (
                <li key={group.id} className="flex items-center justify-between gap-4 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{group.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {typeof group.participantCount === "number"
                        ? `${group.participantCount} ${group.participantCount === 1 ? "participant" : "participants"}`
                        : "Participant count unavailable"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    disabled={isPending}
                    onClick={() => addGroup(group)}
                    aria-label={`Add ${group.name}`}
                  >
                    {pendingId === group.id ? "Adding…" : "Add"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-foreground">Can&apos;t find a group?</p>
            <p className="text-xs text-muted-foreground">
              Refresh discovery from your connected WhatsApp account.
            </p>
          </div>
          <SyncChannelsButton />
        </div>
      </DialogContent>
    </Dialog>
  );
}
