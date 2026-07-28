export default function ChannelsLoading() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6" aria-busy="true">
      <div className="border-b pb-6">
        <div className="space-y-3">
          <div className="h-3 w-20 animate-pulse rounded-sm bg-muted" />
          <div className="h-7 w-32 animate-pulse rounded-sm bg-muted" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded-sm bg-muted" />
        </div>
      </div>
      <div className="overflow-hidden rounded-md border bg-card">
        <div className="flex items-center justify-between border-b p-4">
          <div className="space-y-2">
            <div className="h-4 w-36 animate-pulse rounded-sm bg-muted" />
            <div className="h-3 w-24 animate-pulse rounded-sm bg-muted" />
          </div>
          <div className="h-9 w-24 animate-pulse rounded-md bg-muted" />
        </div>
        {[0, 1, 2].map((item) => (
          <div key={item} className="flex items-center justify-between border-b p-4 last:border-b-0">
            <div className="space-y-2">
              <div className="h-4 w-40 animate-pulse rounded-sm bg-muted" />
              <div className="h-3 w-56 animate-pulse rounded-sm bg-muted" />
            </div>
            <div className="h-6 w-16 animate-pulse rounded-sm bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}