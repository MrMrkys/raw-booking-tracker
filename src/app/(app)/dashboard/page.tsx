import { HelpLink } from '@/components/HelpLink'
import Link from 'next/link'
import { fetchBookings, fetchLeads, fetchRefs } from '@/lib/data'
import { isCurrent, VIEWS } from '@/lib/domain'
import { fmtBothZones, fmtDateTime, todayISO } from '@/lib/format'
import { filterBookings } from '@/lib/list'
import { requireUser } from '@/lib/session'

const SERIES = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)']
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { range } = await searchParams
  const months = range === '6' ? 6 : 12
  const { sb, me, perms } = await requireUser()
  const today = todayISO()
  const [bookings, { routes }, leads, sync] = await Promise.all([fetchBookings(sb), fetchRefs(sb), fetchLeads(sb),
    perms.has('admin.audit') ? sb.from('audit_events').select('at').eq('event_type', 'insightly_intake').order('at', { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null })])
  const lastSync = (sync.data as { at: string } | null)?.at ?? null
  const ctx = { today, userId: me.id, leads }
  const cards = VIEWS.map((v) => ({ ...v, n: filterBookings(bookings, { view: v.key }, ctx).length }))

  // Departures per month for active bookings, split by route.
  const [y0, m0] = today.split('-').map(Number)
  const slots = Array.from({ length: months }, (_, i) => {
    const idx = m0 - 1 + i, y = y0 + Math.floor(idx / 12), m = (idx % 12) + 1
    const from = `${y}-${pad(m)}-01`, to = `${y}-${pad(m)}-${pad(new Date(y, m, 0).getDate())}`
    return { y, m, from, to, label: `${MONTH[m - 1]} ${String(y).slice(2)}`, rows: bookings.filter((b) => isCurrent(b.status) && b.trip_start_date >= from && b.trip_start_date <= to) }
  })
  const colour = new Map(routes.map((r, i) => [r.id, SERIES[i % SERIES.length]]))
  const peak = Math.max(1, ...slots.map((s) => s.rows.length))
  const used = routes.filter((r) => slots.some((s) => s.rows.some((b) => b.route_id === r.id)))
  const total = slots.reduce((n, s) => n + s.rows.length, 0)
  const href = (s: (typeof slots)[number], route?: string) => `/bookings?view=all&from=${s.from}&to=${s.to}${route ? `&route=${route}` : ''}`

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-semibold">Dashboard <HelpLink topic="dashboard" label="Dashboard" /></h1>
        {lastSync && <p className="text-xs text-muted" title={fmtBothZones(lastSync)}>Last booking from Insightly: {fmtDateTime(lastSync)}</p>}
      </div>

      {/* "Needs attention" leads: it is the list that asks for action today. The other counts are quieter context. */}
      <section aria-label="Booking counts" className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[...cards].sort((a, b) => Number(b.key === 'attention') - Number(a.key === 'attention')).map((c) => {
          const lead = c.key === 'attention'
          return (
            <Link key={c.key} href={`/bookings?view=${c.key}`}
              className={`card card-strong p-4 transition-[transform,box-shadow] hover:-translate-y-0.5 focus-visible:-translate-y-0.5 ${lead ? 'col-span-2 !bg-[var(--accent)] !border-transparent text-[var(--accent-ink)] raised' : ''}`}>
              <span className={`block font-semibold tabular-nums ${lead ? 'text-4xl' : 'text-2xl'}`}>{c.n}</span>
              <span className={`mt-1 block text-sm ${lead ? 'font-medium opacity-90' : 'text-muted'}`}>{c.label}{lead ? ': open these first' : ''}</span>
            </Link>
          )
        })}
      </section>

      <section aria-labelledby="dep" className="card card-strong p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 id="dep" className="font-semibold">Departures by month</h2><p className="text-xs text-muted">{total} active trips start in the next {months} months. Select a bar to see those bookings.</p></div>
          <div className="flex gap-1" role="group" aria-label="Time range">
            {[6, 12].map((n) => <Link key={n} href={`/dashboard?range=${n}`} aria-current={months === n ? 'true' : undefined} className={`chip ${months === n ? 'chip-accent' : ''}`}>Next {n} months</Link>)}
          </div>
        </div>

        <div className="mt-5 flex items-end gap-2 h-56 border-b border-line" role="list" aria-label="Departures per month">
          {slots.map((s) => (
            <div key={s.from} role="listitem" className="flex-1 min-w-0 h-full flex flex-col justify-end items-stretch">
              <span className="text-center text-xs tabular-nums mb-1">{s.rows.length || ''}</span>
              <Link href={href(s)} aria-label={`${s.label}: ${s.rows.length} departures`} title={`${s.label}: ${s.rows.length} departures`}
                className="flex flex-col-reverse rounded-t-md overflow-hidden outline-offset-2 hover:opacity-80" style={{ height: `${(s.rows.length / peak) * 100}%`, minHeight: s.rows.length ? 4 : 0 }}>
                {routes.map((r) => {
                  const n = s.rows.filter((b) => b.route_id === r.id).length
                  return n ? <span key={r.id} style={{ flexGrow: n, background: colour.get(r.id) }} title={`${r.name}: ${n}`} /> : null
                })}
              </Link>
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-1" aria-hidden>{slots.map((s) => <span key={s.from} className="flex-1 min-w-0 text-center text-[11px] text-muted truncate">{s.label}</span>)}</div>

        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {used.map((r) => <li key={r.id}><Link href={`/bookings?view=all&route=${r.id}`} className="inline-flex items-center gap-2 hover:underline"><span className="inline-block size-3 rounded-sm" style={{ background: colour.get(r.id) }} />{r.name}</Link></li>)}
        </ul>
      </section>
    </div>
  )
}
