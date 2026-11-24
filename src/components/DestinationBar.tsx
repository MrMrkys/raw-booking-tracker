import { DESTINATIONS, destinationName, type DestinationId } from '@/lib/destination'

/** Destination switcher shown at the top of Bookings, Client issues, Bulletin and Tasks. Plain links, so it works without scripts. */
export function DestinationBar({ path, dest }: { path: string; dest: DestinationId }) {
  return (
    <nav aria-label="Walk destination" className="flex gap-1 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--glass-border)] bg-[var(--glass)] p-1 [scrollbar-width:thin]">
      {DESTINATIONS.map((d) => {
        const on = d.id === dest
        return (
          <a key={d.id} href={`/destination?to=${d.id}&back=${encodeURIComponent(path)}`} aria-current={on ? 'true' : undefined}
            className={`shrink-0 inline-flex items-center gap-2 min-h-10 px-3 rounded-[var(--radius-md)] text-sm whitespace-nowrap transition-colors ${on ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-semibold' : 'text-muted hover:text-ink hover:bg-[var(--hover)]'}`}>
            {d.name}{!d.live && <span className={`text-[11px] rounded-full px-1.5 ${on ? 'bg-[var(--accent-ink)]/20' : 'bg-[var(--hover)]'}`}>Soon</span>}
          </a>
        )
      })}
    </nav>
  )
}

export function DestinationComingSoon({ dest, what }: { dest: DestinationId; what: string }) {
  return (
    <div className="card card-strong p-8 text-center">
      <p className="chip chip-warn">Coming soon</p>
      <p className="mt-3 font-medium">{what} for {destinationName(dest)} is coming soon.</p>
      <p className="mt-1 text-muted">For now, switch to Camino Route above.</p>
    </div>
  )
}
