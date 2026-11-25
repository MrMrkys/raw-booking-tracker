import { Compass } from 'lucide-react'
import { destinationName, type DestinationId } from '@/lib/destination'

/** Shows which destination this workspace is for, with a way back to the destination picker. */
export function DestinationBar({ path, dest }: { path: string; dest: DestinationId }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-lg)] border border-[var(--glass-border)] border-l-4 border-l-[var(--accent)] bg-[var(--glass)] px-4 py-2.5">
      <Compass size={18} aria-hidden className="text-[var(--accent)]" />
      <p className="text-sm"><span className="text-muted">Working on </span><strong className="font-semibold">{destinationName(dest)}</strong></p>
      <a href={`/destinations?back=${encodeURIComponent(path)}`} className="ml-auto text-sm underline text-accent">Change destination</a>
    </div>
  )
}

export function DestinationComingSoon({ dest, what }: { dest: DestinationId; what: string }) {
  return (
    <div className="card card-strong p-8 text-center">
      <p className="chip chip-warn">Coming soon</p>
      <p className="mt-3 font-medium">{what} for {destinationName(dest)} is coming soon.</p>
      <p className="mt-1 text-muted">Choose Camino Route to keep working.</p>
    </div>
  )
}
