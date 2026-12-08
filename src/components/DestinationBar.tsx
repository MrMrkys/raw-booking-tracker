import { Compass } from 'lucide-react'
import { destinationName, type DestinationId } from '@/lib/destination'

/** Shows which destination this workspace is for, with a way back to the destination picker. */
export function DestinationBar({ path, dest }: { path: string; dest: DestinationId }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-pill)] border border-[var(--glass-border)] bg-[var(--glass)] px-4 py-2.5">
      <Compass size={18} aria-hidden className="text-[var(--accent)]" />
      <p className="text-sm"><span className="text-muted">Working on </span><strong className="font-semibold">{destinationName(dest)}</strong></p>
      <a href={`/destinations?back=${encodeURIComponent(path)}`} className="ml-auto text-sm underline text-accent">Change destination</a>
    </div>
  )
}
