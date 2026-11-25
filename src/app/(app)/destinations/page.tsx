import { Castle, Footprints, Mountain, Sun, TreePine } from 'lucide-react'
import { DESTINATIONS, getChosenDestination, safeBack } from '@/lib/destination'
import { requireUser } from '@/lib/session'

const ART = {
  camino: { Icon: Footprints, line: 'Francés, Portugués, Norte, Primitivo, Le Puy and Inglés' },
  uk: { Icon: Castle, line: 'Walking holidays across the United Kingdom' },
  au: { Icon: Sun, line: 'Walking holidays across Australia' },
  nz: { Icon: TreePine, line: 'Walking holidays across New Zealand' },
  alps: { Icon: Mountain, line: 'Walking holidays in the Alps' },
} as const

/** The landing page for Bookings, Client issues, Bulletin and Tasks: pick the destination you are working on. */
export default async function Destinations({ searchParams }: { searchParams: Promise<{ back?: string }> }) {
  const { back } = await searchParams
  await requireUser()
  const to = safeBack(back ?? null)
  const current = await getChosenDestination()
  return (
    <div className="mx-auto w-full max-w-5xl py-4 md:py-10">
      <div className="text-center">
        <h1 className="text-2xl md:text-3xl font-semibold">Which walk are you working on?</h1>
        <p className="mt-2 text-muted">Pick a destination. Bookings, client issues, the bulletin and tasks will all show that destination until you change it.</p>
      </div>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {DESTINATIONS.map((d) => {
          const { Icon, line } = ART[d.id]
          const inner = (
            <>
              <span className={`grid h-14 w-14 place-items-center rounded-2xl ${d.live ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'bg-[var(--hover)] text-muted'}`}><Icon size={28} aria-hidden /></span>
              <span className="mt-4 block text-lg font-semibold">{d.name}</span>
              <span className="mt-1 block text-sm text-muted">{line}</span>
              <span className="mt-4 flex items-center gap-2">
                {d.live ? <span className="chip chip-ok">Open</span> : <span className="chip chip-warn">Coming soon</span>}
                {current === d.id && <span className="chip">Current</span>}
              </span>
            </>
          )
          return (
            <li key={d.id}>
              {d.live ? (
                <a href={`/destination?to=${d.id}&back=${encodeURIComponent(to)}`}
                  className="card card-strong block h-full p-6 transition-transform hover:-translate-y-0.5 hover:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-accent">{inner}</a>
              ) : (
                <div aria-disabled="true" className="card block h-full p-6 opacity-70">{inner}</div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
