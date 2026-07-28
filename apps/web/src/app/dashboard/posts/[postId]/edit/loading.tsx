export default function EditScheduledPostLoading() {
  return (
    <div
      className="mx-auto w-full max-w-3xl space-y-6"
      aria-label="Loading scheduled post editor"
      aria-busy="true"
    >
      <div className="space-y-2 border-b pb-6 motion-safe:animate-pulse">
        <div className="h-3 w-24 rounded-xs bg-muted" />
        <div className="h-8 w-64 rounded-sm bg-muted" />
        <div className="h-4 w-full max-w-xl rounded-sm bg-muted" />
      </div>
      {["content", "image", "groups", "schedule"].map((section) => (
        <div key={section} className="space-y-4 rounded-md border bg-card p-4 motion-safe:animate-pulse">
          <div className="h-5 w-36 rounded-sm bg-muted" />
          <div className="h-10 w-full rounded-sm bg-muted" />
          <div className="h-20 w-full rounded-sm bg-muted" />
        </div>
      ))}
    </div>
  );
}
