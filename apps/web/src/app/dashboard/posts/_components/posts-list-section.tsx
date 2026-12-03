import { Alert, buttonVariants, cn } from "@popapost/ui";
import Link from "next/link";
import {
  listPosts,
  type PostListQueryInput,
  type PostListPage,
} from "@/lib/posts/list-posts";
import { PostsList } from "./posts-list";

function pageHref(page: number, status: PostListPage["status"]): string {
  const parameters = new URLSearchParams();
  if (status) parameters.set("status", status);
  if (page > 1) parameters.set("page", String(page));

  const query = parameters.toString();
  return query ? `/dashboard/history?${query}` : "/dashboard/history";
}

function EmptyPosts({ filtered }: { filtered: boolean }) {
  return (
    <section className="flex min-h-64 items-center justify-center rounded-md border bg-card p-6">
      <div className="max-w-sm text-left">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          {filtered ? "No matching posts" : "No posts yet"}
        </p>
        <h2 className="mt-2 text-base font-semibold">
          {filtered ? "No posts have this status" : "Create your first post"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {filtered
            ? "Choose another status to see your finalized publications."
            : "Add a JPEG, write the WhatsApp caption, choose publishing groups, and schedule it."}
        </p>
        <Link
          href={filtered ? "/dashboard/history" : "/dashboard/content/new"}
          className={buttonVariants({ className: "mt-4 min-h-11 sm:min-h-9" })}
        >
          {filtered ? "View all posts" : "Create post"}
        </Link>
      </div>
    </section>
  );
}

function Pagination({ page }: { page: PostListPage }) {
  const firstResult = (page.page - 1) * page.pageSize + 1;
  const lastResult = Math.min(page.page * page.pageSize, page.totalCount);
  const disabledClass = cn(
    buttonVariants({ variant: "secondary" }),
    "min-h-11 cursor-not-allowed opacity-50 sm:min-h-9"
  );

  return (
    <nav
      aria-label="Posts pagination"
      className="flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-sm text-muted-foreground">
        Showing {firstResult}–{lastResult} of {page.totalCount} posts · Page {page.page} of{" "}
        {page.totalPages}
      </p>
      <div className="flex gap-2">
        {page.hasPreviousPage ? (
          <Link
            rel="prev"
            href={pageHref(page.page - 1, page.status)}
            className={buttonVariants({
              variant: "secondary",
              className: "min-h-11 flex-1 sm:min-h-9 sm:flex-none",
            })}
          >
            Previous
          </Link>
        ) : (
          <span aria-disabled="true" className={cn(disabledClass, "flex-1 sm:flex-none")}>
            Previous
          </span>
        )}
        {page.hasNextPage ? (
          <Link
            rel="next"
            href={pageHref(page.page + 1, page.status)}
            className={buttonVariants({
              variant: "secondary",
              className: "min-h-11 flex-1 sm:min-h-9 sm:flex-none",
            })}
          >
            Next
          </Link>
        ) : (
          <span aria-disabled="true" className={cn(disabledClass, "flex-1 sm:flex-none")}>
            Next
          </span>
        )}
      </div>
    </nav>
  );
}

export async function PostsListSection({
  query,
}: {
  query: PostListQueryInput;
}) {
  const result = await listPosts(query);

  if (!result.success) {
    return (
      <section aria-labelledby="posts-error-heading">
        <Alert tone="error">
          <h2 id="posts-error-heading" className="font-semibold">
            Posts could not be loaded
          </h2>
          <p className="mt-1">Refresh the page or return to the full Posts list.</p>
        </Alert>
        <Link
          href="/dashboard/history"
          className={buttonVariants({
            variant: "secondary",
            className: "mt-3 min-h-11 sm:min-h-9",
          })}
        >
          Return to posts
        </Link>
      </section>
    );
  }

  const page = result.value;

  if (page.outOfRange) {
    return (
      <section className="rounded-md border bg-card p-6" aria-labelledby="page-unavailable-heading">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Page unavailable
        </p>
        <h2 id="page-unavailable-heading" className="mt-2 text-base font-semibold">
          This page has no posts
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The list may have changed since this link was created.
        </p>
        <Link
          href={pageHref(1, page.status)}
          className={buttonVariants({ className: "mt-4 min-h-11 sm:min-h-9" })}
        >
          Go to first page
        </Link>
      </section>
    );
  }

  if (page.totalCount === 0) {
    return <EmptyPosts filtered={page.status !== null} />;
  }

  return (
    <div className="space-y-5">
      <PostsList posts={page.posts} timezone={page.timezone} />
      <Pagination page={page} />
    </div>
  );
}
