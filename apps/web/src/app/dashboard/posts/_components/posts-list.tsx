import { buttonVariants } from "@popapost/ui";
import Link from "next/link";
import type { PostListItem } from "@/lib/posts/list-posts";
import { DeliveryStatusBadge } from "./post-status-badge";

function excerpt(value: string | null, maximumLength = 160): string {
  const normalized = value?.trim().replace(/\s+/g, " ") ?? "";
  if (!normalized) return "No caption available.";

  const characters = Array.from(normalized);
  return characters.length > maximumLength
    ? `${characters.slice(0, maximumLength).join("")}…`
    : normalized;
}

function formatter(timezone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatInstant(
  value: string | null,
  dateFormatter: Intl.DateTimeFormat
): string | null {
  if (!value) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : dateFormatter.format(date);
}

function scheduleLabel(
  post: PostListItem,
  dateFormatter: Intl.DateTimeFormat
): string {
  const earliest = formatInstant(post.earliestScheduledAt, dateFormatter);
  const latest = formatInstant(post.latestScheduledAt, dateFormatter);

  if (!earliest || !latest) return "Schedule unavailable";
  return post.earliestScheduledAt === post.latestScheduledAt
    ? earliest
    : `${earliest} – ${latest}`;
}

export function PostsList({
  posts,
  timezone,
}: {
  posts: PostListItem[];
  timezone: string;
}) {
  const dateFormatter = formatter(timezone);

  return (
    <section aria-labelledby="posts-results-heading">
      <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <h2 id="posts-results-heading" className="text-base font-semibold">
          Post results
        </h2>
        <p className="text-xs text-muted-foreground">Times shown in {timezone}</p>
      </div>

      <div className="overflow-hidden rounded-md border bg-card">
        <div
          className="hidden gap-4 border-b bg-muted px-4 py-2 text-xs font-medium uppercase tracking-wide text-muted-foreground md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
          aria-hidden="true"
        >
          <span>Post</span>
          <span>Schedule</span>
          <span>Status</span>
        </div>

        <ol className="divide-y">
          {posts.map((post) => (
            <li key={post.id}>
              <article className="grid min-w-0 gap-4 p-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] md:items-center">
                <div className="min-w-0">
                  <h3 className="break-words text-sm font-semibold text-foreground">
                    {post.title?.trim() || "Untitled post"}
                  </h3>
                  <p className="mt-1 break-words text-sm text-muted-foreground">
                    {excerpt(post.caption)}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">Sender: {post.senderLabel ?? "Not recorded"}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Created {formatInstant(post.createdAt, dateFormatter) ?? "at an unknown time"}
                  </p>
                </div>

                <dl className="grid gap-3 text-sm sm:grid-cols-2 md:grid-cols-1">
                  <div>
                    <dt className="text-xs text-muted-foreground">Destinations</dt>
                    <dd className="mt-1 text-foreground">
                      {post.destinationCount}{" "}
                      {post.destinationCount === 1 ? "group" : "groups"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Scheduled</dt>
                    <dd className="mt-1 text-foreground">
                      {scheduleLabel(post, dateFormatter)}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap items-center gap-2 md:justify-self-end">
                  <DeliveryStatusBadge status={post.displayState} />
                  {post.canEdit ? (
                    <Link
                      href={`/dashboard/posts/${post.id}/edit`}
                      className={buttonVariants({
                        variant: "secondary",
                        size: "small",
                        className: "min-h-11 sm:min-h-7",
                      })}
                      aria-label={`Edit ${post.title?.trim() || "untitled post"}`}
                    >
                      Edit
                    </Link>
                  ) : null}
                </div>
              </article>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
