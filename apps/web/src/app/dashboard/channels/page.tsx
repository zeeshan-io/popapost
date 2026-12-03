import {getCurrentPostContext} from "@/lib/posts/context";
import {redirect} from "next/navigation";
import Link from "next/link";
import { buttonVariants } from "@popapost/ui";
import { RemoveGroupButton } from "./remove-group-button";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface ChannelRow {
  id: string;
  name: string;
  is_active: boolean;
  is_selected: boolean;
  metadata: { participant_count?: number } | null;
  sender: { label: string; enabled: boolean } | null;
}

function participantLabel(channel: ChannelRow) {
  const count = channel.metadata?.participant_count;
  if (typeof count !== "number") {
    return "Participant count unavailable";
  }

  return `${count} ${count === 1 ? "participant" : "participants"}`;
}

export default async function ChannelsPage() {
  const current=await getCurrentPostContext();
  if(!current.success)redirect("/access");
  const {supabase,context}=current;
  const membership={org_id:context.orgId,role:context.role},membershipError=null;
  const { data, error: channelsError } = membership
    ? await supabase
        .from("channels")
        .select("id, name, is_active, is_selected, metadata, sender:whatsapp_senders(label,enabled)")
        .eq("org_id", membership.org_id)
        .eq("platform", "whatsapp")
        .order("name", { ascending: true })
    : { data: null, error: null };
  const error =
    membershipError ??
    channelsError ??
    (!membership ? new Error("Membership not found") : null);
  const canManage = membership?.role === "owner";
  const discoveredChannels = (data ?? []) as unknown as ChannelRow[];
  const selectedChannels = discoveredChannels.filter((channel) => channel.is_selected && channel.sender?.enabled);
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <header className="border-b pb-6">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Destinations
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Channels</h1>
          <p className="max-w-xl text-sm text-muted-foreground">
            Manage the destinations your organization can publish to.
          </p>
        </div>
      </header>

      {error ? (
        <section className="rounded-md border border-destructive bg-card p-6">
          <h2 className="text-base font-semibold">Channels could not be loaded</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Refresh the page. If the issue continues, check your organization access.
          </p>
        </section>
      ) : (
        <section className="overflow-hidden rounded-md border bg-card">
          <div className="flex flex-col gap-4 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold">WhatsApp</h2>
              <p className="text-xs text-muted-foreground">
                {selectedChannels.length} {selectedChannels.length === 1 ? "group" : "groups"} enabled for publishing
              </p>
            </div>
            {canManage ? <Link href="/dashboard/connections" className={buttonVariants({variant:"secondary",size:"mobile"})}>Manage numbers and groups</Link> : null}
          </div>
          {selectedChannels.length === 0 ? (
            <div className="flex min-h-64 items-center justify-center p-6">
              <div className="max-w-sm text-left">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-md bg-primary-soft text-xl text-primary">
                  W
                </div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  No publishing groups
                </p>
                <h3 className="mt-2 text-base font-semibold">Add your first WhatsApp group</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {canManage
                    ? "Connect a number, then fetch and approve its groups from WhatsApp numbers."
                    : "The organization owner can add a WhatsApp publishing group."}
                </p>
              </div>
            </div>
          ) : (
            <div className="divide-y">
              {selectedChannels.map((channel) => (
                <article
                  key={channel.id}
                  className="flex flex-col gap-3 px-4 py-4 transition-colors duration-150 hover:bg-muted sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-medium text-foreground">
                      {channel.name}
                    </h3>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {channel.sender?.label ?? "WhatsApp group"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="text-muted-foreground">
                      {participantLabel(channel)}
                    </span>
                    <span
                      className={`rounded-sm px-2 py-1 ${
                        channel.is_active
                          ? "bg-primary-soft text-primary"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {channel.is_active ? "Active" : "Unavailable"}
                    </span>
                    {canManage ? (
                      <RemoveGroupButton channelId={channel.id} channelName={channel.name} />
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
