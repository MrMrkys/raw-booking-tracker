/** Shown inside the app frame while a page loads, so a click always gets an answer. */
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="animate-pulse space-y-4" aria-label="Loading">
      <div className="h-7 w-56 rounded-md bg-[var(--hover)]" />
      <div className="h-4 w-80 max-w-full rounded-md bg-[var(--hover)]" />
      <div className="card p-4 space-y-3">
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-5 rounded-md bg-[var(--hover)]" />)}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  )
}
