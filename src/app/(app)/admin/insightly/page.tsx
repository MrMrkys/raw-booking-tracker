import Link from 'next/link'
import { requireUser } from '@/lib/session'
import { ActivityView } from './ActivityView'
import { CrossCheckView } from './CrossCheckView'
import { Backfill } from './backfill/Backfill'
import { Runner as EndDates } from './end-dates/Runner'

export const maxDuration = 60

/**
 * One Insightly page with a card toggle (owner, 7 Dec 2026): Activity (what the webhook and the daily catch-up did) and
 * Cross-check (the old-sheet bookings checked against Insightly, admins only). Both are temporary.
 */
export default async function Insightly({ searchParams }: { searchParams: Promise<{ view?: string; show?: string }> }) {
  const { perms } = await requireUser()
  const sp = await searchParams
  const canCross = perms.has('admin.settings')
  const view = (sp.view === 'crosscheck' || sp.view === 'backfill' || sp.view === 'end-dates') && canCross ? sp.view : 'activity'
  const cards = [
    { key: 'activity', label: 'Activity', hint: 'What Insightly sent and what the app did with it', href: '/admin/insightly' },
    ...(canCross ? [{ key: 'crosscheck', label: 'Cross-check', hint: 'Old-sheet bookings checked against Insightly', href: '/admin/insightly?view=crosscheck' },
      { key: 'backfill', label: 'Backfill', hint: 'Import the new destinations from Insightly', href: '/admin/insightly?view=backfill' },
      { key: 'end-dates', label: 'End dates', hint: 'Fill trip end dates from Insightly', href: '/admin/insightly?view=end-dates' }] : []),
  ]
  return (
    <div className="grid gap-4">
      <h1 className="text-xl font-semibold">Insightly</h1>
      {cards.length > 1 && (
        <nav aria-label="Insightly report" className="grid sm:grid-cols-4 gap-3">
          {cards.map((c) => (
            <Link key={c.key} href={c.href} aria-current={view === c.key ? 'page' : undefined}
              className="tile grid gap-0.5 hover:border-accent aria-[current=page]:border-accent aria-[current=page]:bg-accent-soft">
              <span className="font-medium">{c.label}</span>
              <span className="text-sm text-muted">{c.hint}</span>
            </Link>
          ))}
        </nav>
      )}
      {view === 'crosscheck' ? <CrossCheckView show={sp.show} /> : view === 'backfill' ? <Backfill /> : view === 'end-dates' ? <EndDates /> : <ActivityView show={sp.show} />}
    </div>
  )
}
