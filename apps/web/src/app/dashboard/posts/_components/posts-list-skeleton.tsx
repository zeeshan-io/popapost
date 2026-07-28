export function PostsListSkeleton() {
  return (
    <section aria-label="Loading posts" aria-busy="true">
      <div className="mb-3 flex items-center justify-between gap-4">
        <div className="h-5 w-24 rounded-sm bg-muted motion-safe:animate-pulse" />
        <div className="h-4 w-40 rounded-sm bg-muted motion-safe:animate-pulse" />
      </div>
      <div className="overflow-hidden rounded-md border bg-card">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="grid gap-4 border-b p-4 last:border-b-0 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
          >
            <div className="space-y-2">
              <div className="h-4 w-40 max-w-full rounded-sm bg-muted motion-safe:animate-pulse" />
              <div className="h-4 w-full rounded-sm bg-muted motion-safe:animate-pulse" />
              <div className="h-3 w-32 rounded-sm bg-muted motion-safe:animate-pulse" />
            </div>
            <div className="space-y-2">
              <div className="h-3 w-20 rounded-sm bg-muted motion-safe:animate-pulse" />
              <div className="h-4 w-36 rounded-sm bg-muted motion-safe:animate-pulse" />
            </div>
            <div className="flex gap-2">
              <div className="h-6 w-20 rounded-sm bg-muted motion-safe:animate-pulse" />
              <div className="h-7 w-14 rounded-sm bg-muted motion-safe:animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
