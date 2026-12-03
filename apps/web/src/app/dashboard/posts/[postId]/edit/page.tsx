import { buttonVariants } from "@popapost/ui";
import Link from "next/link";
import { getScheduledPostEdit } from "@/lib/posts/get-scheduled-post-edit";
import { EditPostForm } from "./edit-post-form";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function EditScheduledPostPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  const result = await getScheduledPostEdit(postId);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <header className="border-b pb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Publishing
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Edit scheduled post</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Update the content, private JPEG, publishing groups, or delivery time before processing starts.
        </p>
      </header>

      {!result.success ? (
        <section className="rounded-md border bg-card p-6" aria-labelledby="edit-unavailable-heading">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Edit unavailable
          </p>
          <h2 id="edit-unavailable-heading" className="mt-2 text-base font-semibold">
            This post cannot be edited
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{result.error}</p>
          <Link
            href="/dashboard"
            className={buttonVariants({
              variant: "secondary",
              className: "mt-4 min-h-11 sm:min-h-9",
            })}
          >
            Back to posts
          </Link>
        </section>
      ) : result.data.channels.length === 0 ? (
        <section className="rounded-md border bg-card p-6" aria-labelledby="edit-no-groups-heading">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            No publishing groups
          </p>
          <h2 id="edit-no-groups-heading" className="mt-2 text-base font-semibold">
            Add an approved WhatsApp group first
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            A scheduled post must keep at least one active publishing destination.
          </p>
          <Link
            href="/dashboard/channels"
            className={buttonVariants({ className: "mt-4 min-h-11 sm:min-h-9" })}
          >
            Manage channels
          </Link>
        </section>
      ) : (
        <EditPostForm
          key={result.data.postId}
          postId={result.data.postId}
          editKey={crypto.randomUUID()}
          expectedUpdatedAt={result.data.expectedUpdatedAt}
          initialTitle={result.data.title}
          initialCaption={result.data.caption}
          initialScheduledLocal={result.data.scheduledLocal}
          initialSelectedChannelIds={result.data.selectedChannelIds}
          unavailableDestinationCount={result.data.unavailableDestinationCount}
          timezone={result.data.timezone}
          channels={result.data.channels}
          senders={result.data.senders}
          initialSenderId={result.data.senderId}
        />
      )}
    </div>
  );
}
