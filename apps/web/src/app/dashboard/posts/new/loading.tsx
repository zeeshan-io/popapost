export default function CreatePostLoading() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6" aria-busy="true">
      <div className="space-y-3 border-b pb-6">
        <div className="h-3 w-20 animate-pulse rounded-sm bg-muted" />
        <div className="h-7 w-36 animate-pulse rounded-sm bg-muted" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded-sm bg-muted" />
      </div>
      {[0, 1, 2, 3].map((item) => (
        <div key={item} className="space-y-3 rounded-md border bg-card p-4">
          <div className="h-5 w-32 animate-pulse rounded-sm bg-muted" />
          <div className="h-4 w-64 max-w-full animate-pulse rounded-sm bg-muted" />
          <div className="h-10 w-full animate-pulse rounded-sm bg-muted" />
        </div>
      ))}
    </div>
  );
}