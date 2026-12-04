export default function AppLoading() {
  return (
    <div role="status" aria-live="polite" className="grid gap-8">
      <span className="sr-only">Loading…</span>
      <div className="grid gap-2 border-b pb-6">
        <div className="h-7 w-56 animate-pulse rounded-md bg-muted" />
        <div className="h-4 w-80 animate-pulse rounded-md bg-muted" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((key) => (
          <div key={key} className="h-24 animate-pulse rounded-xl border bg-muted/50" />
        ))}
      </div>
    </div>
  );
}
