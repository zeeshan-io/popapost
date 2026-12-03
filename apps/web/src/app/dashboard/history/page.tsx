import { buttonVariants } from "@popapost/ui";
import Link from "next/link";
import { Suspense } from "react";
import { normalizePostListQuery } from "@/lib/posts/list-posts";
import { PostStatusFilter } from "../posts/_components/post-status-filter";
import { PostsListSection } from "../posts/_components/posts-list-section";
import { PostsListSkeleton } from "../posts/_components/posts-list-skeleton";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    created?: string | string[];
    updated?: string | string[];
    status?: string | string[];
    page?: string | string[];
  }>;
}) {
  const parameters = await searchParams;
  const normalized = normalizePostListQuery(parameters);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <header className="flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Publishing
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Delivery history</h1>
          <p className="text-sm text-muted-foreground">
            Review every scheduled, submitted and completed post.
          </p>
        </div>
        <Link
          href="/dashboard/schedule?plan=1"
          className={buttonVariants({ className: "min-h-11 sm:min-h-9" })}
        >
          Plan schedule
        </Link>
      </header>

      {parameters.created === "1" ? (
        <div className="rounded-md border border-primary bg-primary-soft px-4 py-3 text-sm text-primary" role="status">
          The post was scheduled successfully.
        </div>
      ) : null}

      {parameters.updated === "1" ? (
        <div className="rounded-md border border-primary bg-primary-soft px-4 py-3 text-sm text-primary" role="status">
          The scheduled post was updated successfully.
        </div>
      ) : null}

      <PostStatusFilter currentStatus={normalized.status} />

      <Suspense
        key={`${normalized.status ?? "all"}-${normalized.page}`}
        fallback={<PostsListSkeleton />}
      >
        <PostsListSection query={parameters} />
      </Suspense>
    </div>
  );
}
