import { buttonVariants } from "@popapost/ui";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { CreatePostForm, type PublishingChannelOption } from "./post-form";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function CreatePostPage() {
  const submissionKey = crypto.randomUUID();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: membership } = user
    ? await supabase
        .from("memberships")
        .select("org_id")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle()
    : { data: null };
  const { data: organization } = membership
    ? await supabase
        .from("organizations")
        .select("timezone")
        .eq("id", membership.org_id)
        .single()
    : { data: null };
  const { data: channelData, error } = membership
    ? await supabase
        .from("channels")
        .select("id, name, metadata")
        .eq("org_id", membership.org_id)
        .eq("platform", "whatsapp")
        .eq("is_active", true)
        .eq("is_selected", true)
        .order("name", { ascending: true })
    : { data: null, error: null };

  const channels: PublishingChannelOption[] = (channelData ?? []).map((channel) => ({
    id: channel.id,
    name: channel.name,
    participantCount:
      typeof channel.metadata?.participant_count === "number"
        ? channel.metadata.participant_count
        : null,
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
            href="/dashboard/channels"
            className={buttonVariants({ className: "mt-4 min-h-11 sm:min-h-9" })}
          >
            Manage channels
          </Link>
        </section>
      ) : (
        <CreatePostForm
          key={submissionKey}
          submissionKey={submissionKey}
          timezone={organization.timezone}
          channels={channels}
        />
      )}
    </div>
  );
}