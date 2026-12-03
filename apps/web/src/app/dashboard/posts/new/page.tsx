import { buttonVariants } from "@popapost/ui";
import Link from "next/link";
import { getCurrentPostContext } from "@/lib/posts/context";
import type { WhatsAppSenderOption } from "@popapost/core";
import { Alert } from "@popapost/ui";
import { CreatePostForm, type PublishingChannelOption } from "./post-form";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function CreatePostPage() {
  const submissionKey = crypto.randomUUID();
  const current = await getCurrentPostContext({ requirePublishing: true });
  if (!current.success) return <Alert tone="error">{current.error}</Alert>;
  const { context, supabase } = current;
  const organization = { timezone: context.timezone };
  const senderResult = await supabase.from("whatsapp_senders").select("id,label,state,enabled")
    .eq("org_id",context.orgId).eq("enabled",true).order("label").limit(10);
  const senders = (senderResult.data ?? []) as WhatsAppSenderOption[];
  const channelResult = senders.length ? await supabase.from("channels").select("id,name,metadata,sender_id")
    .eq("org_id",context.orgId).eq("platform","whatsapp").eq("is_active",true).eq("is_selected",true)
    .in("sender_id",senders.map(sender=>sender.id)).order("name") : { data:[],error:null };
  const error = senderResult.error ?? channelResult.error;
  const channels: PublishingChannelOption[] = (channelResult.data ?? []).map(channel=>({
    id:channel.id, senderId:channel.sender_id, name:channel.name,
    participantCount:typeof channel.metadata?.participant_count === "number" ? channel.metadata.participant_count : null,
  }));

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <header className="border-b pb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Publishing
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Create post</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Create one WhatsApp publication and schedule it for your approved groups.
        </p>
      </header>

      {error || !organization ? (
        <section className="rounded-md border border-destructive bg-card p-6">
          <h2 className="text-base font-semibold">The post form could not be loaded</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Refresh the page. If this continues, check your organization access.
          </p>
        </section>
      ) : channels.length === 0 ? (
        <section className="rounded-md border bg-card p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            No publishing groups
          </p>
          <h2 className="mt-2 text-base font-semibold">Add a WhatsApp group first</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Create Post only shows active groups approved on the Channels page.
          </p>
          <Link
            href="/dashboard/connections"
            className={buttonVariants({ className: "mt-4 min-h-11 sm:min-h-9" })}
          >
            Manage WhatsApp numbers
          </Link>
        </section>
      ) : (
        <CreatePostForm
          submissionKey={submissionKey}
          timezone={organization.timezone}
          channels={channels}
          senders={senders}
        />
      )}
    </div>
  );
}
