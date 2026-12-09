import { ClientMap } from '@/components/ClientMap'
import { DestinationBar } from '@/components/DestinationBar'
import { HelpLink } from '@/components/HelpLink'
import { AlertTriangle, Banknote, CalendarClock, ClipboardList, ListTodo, MessageSquareWarning, PlaneTakeoff, UsersRound, Wrench } from 'lucide-react'
import Link from 'next/link'
import { parseMapParams } from '@/lib/client-map'
import { fetchBookings, fetchLeads, fetchRefs } from '@/lib/data'
import { CHECKLIST, defaultStatus, isCurrent, isOpenItem, ITEM_TODO, SUPPLIER_STATUS } from '@/lib/domain'
import { fmtBothZones, fmtDate, fmtDateTime, fmtMoney, leadName, todayISO } from '@/lib/format'
import { isUrgent, outstandingItems, paxWarning, paymentState, URGENT_DAYS } from '@/lib/outstanding'
import { getDestination } from '@/lib/destination'
import { filterBookings } from '@/lib/list'
import { requireUser } from '@/lib/session'
import type { Booking } from '@/lib/types'

const SERIES = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)']
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')
const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const money = (n: number) => fmtMoney(Math.round(n)).replace(/\.00$/, '')
const pax = (b: Booking) => b.pax_count ?? b.travellers.length
/** Sale value of a booking: net price per person (or price less discount) times travellers. */
const value = (b: Booking) => ((b.net_price_pp ?? (b.price_pp != null ? b.price_pp - (b.discount_pp ?? 0) : 0)) || 0) * pax(b)
const SUPPLIERS = CHECKLIST.filter((c) => c.kind === 'supplier')
const SUPPLIER_TONE: Record<string, string> = { complete: 'var(--ok)', almost_complete: 'var(--c1)', pending_confirmation: 'var(--warn)', cancelled: 'var(--bad)', not_applicable: 'var(--line-strong)' }

type Task = { assigned_to: string; due_date: string; status: 'og' | 'done' | 'problem' }
type Issue = { contact_date: string; resolved_date: string | null; handled_by: string | null }
type IconT = typeof AlertTriangle

function TileIcon({ i: I, warn }: { i: IconT; warn?: boolean }) {
  return <span className={`grid size-8 shrink-0 place-items-center rounded-[var(--radius-md)] ${warn ? 'bg-warn-soft text-warn' : 'bg-accent-soft text-accent'}`}><I size={17} aria-hidden /></span>
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string; map?: string; region?: string }> }) {
  const { range, map, region } = await searchParams
  const mapParams = parseMapParams(map, region)
  const months = range === '6' ? 6 : 12
  const { sb, me, perms } = await requireUser()
  const today = todayISO()
  // Counts and links match the lists they open, which show the chosen destination only.
  const dest = await getDestination()
  const [allBookings, { routes: allRoutes, users }, leads, sync, taskRes, issueRes] = await Promise.all([fetchBookings(sb), fetchRefs(sb), fetchLeads(sb),
    perms.has('admin.audit') ? sb.from('audit_events').select('at').eq('event_type', 'insightly_intake').order('at', { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
    sb.from('tasks').select('assigned_to,due_date,status').eq('destination', dest).neq('status', 'done').limit(2000),
    sb.from('complaints').select('contact_date,resolved_date,handled_by').eq('destination', dest).is('resolved_date', null).limit(2000),
  ])
  // One fetch for all destinations feeds the client map; every other tile keeps to the chosen one.
  const bookings = allBookings.filter((b) => b.destination === dest)
  const routes = allRoutes.filter((r) => r.destination === dest)
  const lastSync = (sync.data as { at: string } | null)?.at ?? null
  const tasks = ((taskRes.data ?? []) as Task[]).filter((t) => t.status !== 'done')
  const issues = ((issueRes.data ?? []) as Issue[]).filter((i) => !i.resolved_date)
  const ctx = { today, userId: me.id, leads }
  const routeName = new Map(routes.map((r) => [r.id, r.name]))
  const colour = new Map(routes.map((r, i) => [r.id, SERIES[i % SERIES.length]]))

  // Forward book: current (Open or WON) bookings whose trip has not started. Most tiles look at these.
  const forward = bookings.filter((b) => isCurrent(b.status) && b.trip_start_date >= today)
  const open = new Map(forward.map((b) => [b.id, outstandingItems(b, today, leads)]))
  const attention = filterBookings(bookings, { view: 'attention' }, ctx).sort((a, b) => a.trip_start_date.localeCompare(b.trip_start_date))
  const withDue = attention.map((b) => ({ b, due: (open.get(b.id) ?? outstandingItems(b, today, leads)).filter((o) => o.due), urgent: isUrgent(b.trip_start_date, today) })).filter((x) => x.due.length)
  // Two groups, so the work that cannot wait is not mixed with the work that can: trips starting within 14 days, then the rest.
  const groups = [
    { id: 'urgent', title: `Starting within ${URGENT_DAYS} days`, empty: `Nothing due on trips starting in the next ${URGENT_DAYS} days.`, rows: withDue.filter((x) => x.urgent), href: `/bookings?view=attention&from=${today}&to=${addDays(today, URGENT_DAYS)}` },
    { id: 'later', title: 'Coming up', empty: 'Nothing due on later trips.', rows: withDue.filter((x) => !x.urgent), href: `/bookings?view=attention&from=${addDays(today, URGENT_DAYS + 1)}` },
  ]
  const PER_GROUP = 5

  // At a glance
  const in30 = forward.filter((b) => b.trip_start_date <= addDays(today, 30))
  const unpaid = forward.filter((b) => paymentState(b) !== 'paid_in_full')
  const overdueTasks = tasks.filter((t) => t.due_date < today)
  const staleIssues = issues.filter((i) => i.contact_date <= addDays(today, -7))
  const kpis: { label: string; n: number; sub: string; href: string; icon: IconT; warn?: boolean }[] = [
    { label: 'Departing in 30 days', n: in30.length, sub: `${in30.reduce((s, b) => s + pax(b), 0)} travellers`, href: '/bookings?view=next30', icon: PlaneTakeoff },
    { label: 'Needs attention', n: attention.length, sub: `${attention.filter((b) => isUrgent(b.trip_start_date, today)).length} start within ${URGENT_DAYS} days`, href: '/bookings?view=attention', icon: AlertTriangle, warn: true },
    { label: 'Awaiting payment', n: unpaid.length, sub: `${money(unpaid.reduce((s, b) => s + value(b), 0))} in those bookings`, href: '/bookings?view=awaiting', icon: Banknote },
    { label: 'Open client issues', n: issues.length, sub: `${staleIssues.length} open over 7 days`, href: '/complaints', icon: MessageSquareWarning, warn: staleIssues.length > 0 },
    { label: 'Overdue tasks', n: overdueTasks.length, sub: `${tasks.length} open in all`, href: '/tasks', icon: ListTodo, warn: true },
  ]

  // Departing soon: the next 14 days, with how ready each trip is (share of checklist items closed).
  const soon = [...forward].sort((a, z) => a.trip_start_date.localeCompare(z.trip_start_date)).slice(0, 6).map((b) => {
    const closed = CHECKLIST.filter((c) => !isOpenItem(c.kind, b.checklist_items.find((i) => i.item === c.key)?.status ?? defaultStatus(c.kind))).length
    return { b, ready: Math.round((closed / CHECKLIST.length) * 100), days: Math.round((Date.parse(b.trip_start_date) - Date.parse(today)) / 86_400_000) }
  })

  // Outstanding by type: every due item across the forward book, grouped by what it is.
  const byType = new Map<string, { label: string; n: number }>()
  for (const items of open.values()) for (const o of items) if (o.due) {
    const key = o.key.startsWith('addon') ? 'addon' : o.key
    const label = key === 'addon' ? 'Confirm add-ons' : (ITEM_TODO[key] ?? o.label)
    byType.set(key, { label, n: (byType.get(key)?.n ?? 0) + 1 })
  }
  const types = [...byType.entries()].sort((a, z) => z[1].n - a[1].n).slice(0, 8)
  const typePeak = Math.max(1, ...types.map(([, t]) => t.n))
  const listFilter = new Set<string>(['vt_ref', ...CHECKLIST.map((c) => c.key)])

  // Supplier readiness for trips in the next 60 days.
  const next60 = forward.filter((b) => b.trip_start_date <= addDays(today, 60))
  const supplier = SUPPLIERS.map((c) => {
    const counts = Object.keys(SUPPLIER_STATUS).map((s) => ({ s, n: next60.filter((b) => (b.checklist_items.find((i) => i.item === c.key)?.status ?? defaultStatus(c.kind)) === s).length })).filter((x) => x.n)
    return { c, counts, done: counts.find((x) => x.s === 'complete')?.n ?? 0 }
  })

  // Team workload: forward bookings each person owns, due items on them, their overdue tasks and open issues.
  const team = users.filter((u) => u.active && u.role).map((u) => {
    const mine = forward.filter((b) => b.sales_agent_id === u.id || b.ops_owner_id === u.id)
    return { u, sales: forward.filter((b) => b.sales_agent_id === u.id).length, ops: forward.filter((b) => b.ops_owner_id === u.id).length,
      due: mine.reduce((s, b) => s + (open.get(b.id) ?? []).filter((o) => o.due).length, 0), overdue: overdueTasks.filter((t) => t.assigned_to === u.id).length,
      issues: issues.filter((i) => i.handled_by === u.id).length }
  }).sort((a, z) => z.due - a.due)
  const duePeak = Math.max(1, ...team.map((t) => t.due))

  // Sales by route across the forward book.
  const sales = routes.map((r) => {
    const rows = forward.filter((b) => b.route_id === r.id)
    const margins = rows.map((b) => b.margin_after_dis).filter((m): m is number => m != null)
    return { r, bookings: rows.length, pax: rows.reduce((s, b) => s + pax(b), 0), value: rows.reduce((s, b) => s + value(b), 0), margin: margins.length ? margins.reduce((s, m) => s + m, 0) / margins.length : null }
  }).filter((x) => x.bookings).sort((a, z) => z.value - a.value)
  const salesTotal = sales.reduce((s, x) => s + x.value, 0)
  const salesPeak = Math.max(1, ...sales.map((x) => x.value))
  const bookedThisMonth = bookings.filter((b) => isCurrent(b.status) && (b.date_booked ?? '').slice(0, 7) === today.slice(0, 7)).length

  // Data to fix: records that make the other numbers wrong.
  const fixes = [
    { label: ITEM_TODO.vt_ref, n: forward.filter((b) => !b.vt_ref).length, href: '/bookings?view=all&checklist=vt_ref' },
    { label: 'From Insightly: check', n: forward.filter((b) => b.needs_review).length, href: '/bookings?view=all' },
    { label: 'No Ops owner', n: forward.filter((b) => !b.ops_owner_id).length, href: '/bookings?view=all' },
    { label: 'Passenger count differs from travellers', n: forward.filter((b) => paxWarning(b)).length, href: '/bookings?view=all' },
  ]

  // Departures per month for active bookings, split by route.
  const [y0, m0] = today.split('-').map(Number)
  const slots = Array.from({ length: months }, (_, i) => {
    const idx = m0 - 1 + i, y = y0 + Math.floor(idx / 12), m = (idx % 12) + 1
    const from = `${y}-${pad(m)}-01`, to = `${y}-${pad(m)}-${pad(new Date(y, m, 0).getDate())}`
    return { y, m, from, to, label: `${MONTH[m - 1]} ${String(y).slice(2)}`, rows: bookings.filter((b) => isCurrent(b.status) && b.trip_start_date >= from && b.trip_start_date <= to) }
  })
  const peak = Math.max(1, ...slots.map((s) => s.rows.length))
  const used = routes.filter((r) => slots.some((s) => s.rows.some((b) => b.route_id === r.id)))
  const total = slots.reduce((n, s) => n + s.rows.length, 0)
  const href = (s: (typeof slots)[number], route?: string) => `/bookings?view=all&from=${s.from}&to=${s.to}${route ? `&route=${route}` : ''}`

  return (
    <div className="grid gap-[var(--gap-bento)]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold">Dashboard <HelpLink topic="dashboard" label="Dashboard" /></h1>
        {lastSync && <p className="text-xs text-muted" title={fmtBothZones(lastSync)}>Last booking from Insightly: {fmtDateTime(lastSync)}</p>}
      </div>
      <ClientMap bookings={allBookings} routes={allRoutes} today={today} view={mapParams.view} region={mapParams.region} range={range} canFixEndDates={perms.has('admin.settings')} />
      <DestinationBar path="/dashboard" dest={dest} />

      <div className="bento">
        {/* 1. At a glance: five numbers, each opening the list behind it. */}
        <section aria-label="At a glance" className="tile !p-2 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-1">
          {kpis.map((k) => {
            const hot = k.warn && k.n > 0
            return (
              <Link key={k.label} href={k.href} className="row-hover rounded-[var(--radius-lg)] p-3 grid gap-1 content-start">
                <span className="flex items-center gap-2 text-sm text-muted"><k.icon size={16} aria-hidden className={hot ? 'text-warn' : 'text-accent'} />{k.label}</span>
                <span className={`text-3xl font-bold tabular-nums leading-none ${hot ? 'text-warn' : ''}`}>{k.n}</span>
                <span className="text-xs text-muted">{k.sub}</span>
              </Link>
            )
          })}
        </section>

        {/* 2. The work: what is due, in two groups by how soon the trip starts, soonest first. */}
        <section aria-labelledby="att" className="tile lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="att" className="tile-title !text-base"><TileIcon i={AlertTriangle} warn />Needs attention</h2>
            <Link href="/bookings?view=attention" className="text-sm underline text-accent">See all {attention.length}</Link>
          </div>
          <p className="mt-1 text-xs text-muted">Trips not yet started with something due. Orange: the trip starts within {URGENT_DAYS} days.</p>
          {groups.map((g) => (
            <div key={g.id} className="mt-3" role="group" aria-labelledby={`att-${g.id}`}>
              <div className="flex items-baseline justify-between gap-2">
                <h3 id={`att-${g.id}`} className="tile-label">{g.title} <span className="tabular-nums">({g.rows.length})</span></h3>
                {g.rows.length > PER_GROUP && <Link href={g.href} className="text-xs underline text-accent">See all {g.rows.length}</Link>}
              </div>
              {g.rows.length ? (
                <ul className="mt-1 grid">
                  {g.rows.slice(0, PER_GROUP).map(({ b, due, urgent }) => (
                    <li key={b.id} className="border-t border-line first:border-t-0">
                      <Link href={`/bookings/${b.id}`} className="row-hover -mx-2 px-2 py-2.5 rounded-[var(--radius-md)] grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 gap-y-1 items-baseline">
                        <span className={`tabular-nums text-sm row-span-2 ${urgent ? 'text-warn font-semibold' : 'text-muted'}`}>{fmtDate(b.trip_start_date)}</span>
                        <span className="font-medium sm:truncate">{leadName(b)}<span className="text-muted font-normal max-sm:block max-sm:text-sm"><span className="max-sm:hidden"> · </span>{routeName.get(b.route_id)}</span></span>
                        <span><span className={`chip !whitespace-normal ${urgent ? 'chip-warn' : 'text-ink'}`}>{due[0].label}{due.length > 1 ? ` +${due.length - 1} more` : ''}</span></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-1 text-sm text-muted">{g.empty}</p>}
            </div>
          ))}
        </section>

        {/* 3. Departing soon: is each trip in the next two weeks ready to go? */}
        <section aria-labelledby="soon" className="tile lg:col-span-5">
          <h2 id="soon" className="tile-title !text-base"><TileIcon i={CalendarClock} />Next departures</h2>
          <p className="mt-1 text-xs text-muted">The next 6 trips. Ready: share of the {CHECKLIST.length} checklist items closed; orange days: within {URGENT_DAYS} days.</p>
          {soon.length ? (
            <ul className="mt-2 grid">
              {soon.map(({ b, ready, days }) => (
                <li key={b.id} className="border-t border-line first:border-t-0">
                  <Link href={`/bookings/${b.id}`} className="row-hover -mx-2 px-2 py-2.5 rounded-[var(--radius-md)] grid grid-cols-[3.25rem_minmax(0,1fr)_5.5rem] gap-3 items-center">
                    <span className={`tile-inset !p-1 text-center leading-tight ${days <= URGENT_DAYS ? '!bg-warn-soft text-warn' : ''}`}><b className="block tabular-nums">{days}</b><span className="text-[11px] text-muted">{days === 1 ? 'day' : 'days'}</span></span>
                    <span className="min-w-0"><span className="block font-medium truncate">{leadName(b)} <span className="text-muted font-normal">· {pax(b)} pax</span></span><span className="block text-xs text-muted truncate">{routeName.get(b.route_id)}</span></span>
                    <span className="grid gap-1 text-right">
                      <span className={`text-sm font-semibold tabular-nums ${ready < 60 ? 'text-warn' : ready === 100 ? 'text-ok' : ''}`}>{ready}% ready</span>
                      <span aria-hidden className="h-1.5 rounded-full bg-line-strong overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${ready}%`, background: ready < 60 ? 'var(--warn)' : 'var(--ok)' }} /></span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">No upcoming trips.</p>}
        </section>

        {/* 4. Outstanding by type: which kind of job is piling up across all bookings. */}
        <section aria-labelledby="types" className="tile md:col-span-6 xl:col-span-4">
          <h2 id="types" className="tile-title !text-base"><TileIcon i={ClipboardList} />Outstanding by type</h2>
          <p className="mt-1 text-xs text-muted">Due items across every trip not yet started.</p>
          <ul className="mt-3 grid gap-1">
            {types.map(([key, t]) => {
              const row = <><span className="flex items-baseline justify-between gap-3"><span className="truncate">{t.label}</span><span className="tabular-nums font-semibold">{t.n}</span></span><span aria-hidden className="h-1.5 rounded-full bg-[var(--tile-inset)] overflow-hidden"><span className="block h-full rounded-full bg-accent" style={{ width: `${(t.n / typePeak) * 100}%` }} /></span></>
              const cls = 'grid gap-1 text-sm -mx-1.5 px-1.5 py-1.5 rounded-[var(--radius-sm)]'
              return <li key={key}>{listFilter.has(key) ? <Link href={`/bookings?view=all&checklist=${key}`} className={`${cls} row-hover`}>{row}</Link> : <span className={cls}>{row}</span>}</li>
            })}
            {!types.length && <li className="text-muted">Nothing due.</li>}
          </ul>
        </section>

        {/* 5. Supplier readiness: hotel, transfers and bags for trips in the next 60 days. */}
        <section aria-labelledby="sup" className="tile md:col-span-6 xl:col-span-4">
          <h2 id="sup" className="tile-title !text-base"><TileIcon i={Wrench} />Suppliers, next 60 days</h2>
          <p className="mt-1 text-xs text-muted">{next60.length} trips. Each bar is all of them, split by status.</p>
          <ul className="mt-3 grid gap-3.5">
            {supplier.map(({ c, counts, done }) => (
              <li key={c.key} className="grid gap-1.5">
                <span className="flex justify-between text-sm"><span className="font-medium">{c.label}</span><span className="tabular-nums text-muted">{done} of {next60.length} complete</span></span>
                <span className="flex h-2.5 gap-0.5 rounded-full overflow-hidden" role="img" aria-label={counts.map((x) => `${SUPPLIER_STATUS[x.s as keyof typeof SUPPLIER_STATUS]}: ${x.n}`).join(', ')}>
                  {counts.map((x) => <span key={x.s} style={{ flexGrow: x.n, background: SUPPLIER_TONE[x.s] }} />)}
                </span>
              </li>
            ))}
          </ul>
          <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            {(['complete', 'almost_complete', 'pending_confirmation', 'cancelled'] as const).map((s) => <li key={s} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: SUPPLIER_TONE[s] }} />{SUPPLIER_STATUS[s]}</li>)}
          </ul>
        </section>

        {/* 6. Data to fix: records that make the other numbers wrong. */}
        <section aria-labelledby="fix" className="tile xl:col-span-4">
          <h2 id="fix" className="tile-title !text-base"><TileIcon i={AlertTriangle} />Data to fix</h2>
          <p className="mt-1 text-xs text-muted">Trips not yet started with missing or conflicting details.</p>
          <ul className="mt-2 grid">
            {fixes.map((f) => (
              <li key={f.label} className="border-t border-line first:border-t-0">
                <Link href={f.href} className="row-hover -mx-2 px-2 py-2 rounded-[var(--radius-md)] flex items-center justify-between gap-3">
                  <span>{f.label}</span><span className={`chip tabular-nums ${f.n ? 'chip-warn' : 'chip-ok'}`}>{f.n}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* 7. Team workload: who carries what. */}
        <section aria-labelledby="team" className="tile lg:col-span-7 overflow-x-auto">
          <h2 id="team" className="tile-title !text-base"><TileIcon i={UsersRound} />Team workload</h2>
          <p className="mt-1 text-xs text-muted">Trips not yet started that each person owns, and what is waiting on them.</p>
          <table className="mt-2 w-full text-sm">
            <thead><tr><th className="th !px-2">Person</th><th className="th !px-2 text-right">Sales</th><th className="th !px-2 text-right">Ops</th><th className="th !px-2 w-[36%]">Due items on their trips</th><th className="th !px-2 text-right">Overdue tasks</th><th className="th !px-2 text-right">Open issues</th></tr></thead>
            <tbody>
              {team.map((t) => (
                <tr key={t.u.id} className="row-hover">
                  <td className="td !px-2 font-medium whitespace-nowrap">{t.u.display_name}</td>
                  <td className="td !px-2 text-right tabular-nums">{t.sales}</td>
                  <td className="td !px-2 text-right tabular-nums">{t.ops}</td>
                  <td className="td !px-2"><span className="flex items-center gap-2"><span aria-hidden className="h-2 grow rounded-full bg-[var(--tile-inset)] overflow-hidden"><span className="block h-full rounded-full bg-accent" style={{ width: `${(t.due / duePeak) * 100}%` }} /></span><span className="tabular-nums w-6 text-right">{t.due}</span></span></td>
                  <td className={`td !px-2 text-right tabular-nums ${t.overdue ? 'text-warn font-semibold' : 'text-muted'}`}>{t.overdue}</td>
                  <td className={`td !px-2 text-right tabular-nums ${t.issues ? '' : 'text-muted'}`}>{t.issues}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* 8. Sales by route: the forward book's value and margin per route. */}
        <section aria-labelledby="sales" className="tile lg:col-span-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 id="sales" className="tile-title !text-base"><TileIcon i={Banknote} />Sales by route</h2>
            <span className="text-right"><span className="block text-xl font-bold tabular-nums leading-none">{money(salesTotal)}</span><span className="text-xs text-muted">{bookedThisMonth} booked this month</span></span>
          </div>
          <p className="mt-1 text-xs text-muted">Net price × travellers, Open and WON trips not yet started (AUD).</p>
          <ul className="mt-3 grid gap-2">
            {sales.map((x) => (
              <li key={x.r.id}>
                <Link href={`/bookings?view=all&route=${x.r.id}`} className="row-hover -mx-1.5 px-1.5 py-1 rounded-[var(--radius-sm)] grid gap-1.5">
                  <span className="flex items-baseline justify-between gap-3 text-sm"><span className="inline-flex items-center gap-2 font-medium min-w-0"><span className="size-2.5 shrink-0 rounded-sm" style={{ background: colour.get(x.r.id) }} /><span className="truncate">{x.r.name}</span></span><span className="tabular-nums font-semibold">{money(x.value)}</span></span>
                  <span aria-hidden className="h-2 rounded-full bg-[var(--tile-inset)] overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${(x.value / salesPeak) * 100}%`, background: colour.get(x.r.id) }} /></span>
                  <span className="text-xs text-muted tabular-nums">{x.bookings} bookings · {x.pax} travellers{x.margin != null && ` · ${x.margin.toFixed(1)}% avg margin`}</span>
                </Link>
              </li>
            ))}
            {!sales.length && <li className="text-muted">No forward bookings.</li>}
          </ul>
        </section>

        {/* 9. Departures by month (same chart as before). */}
        <section aria-labelledby="dep" className="tile">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 id="dep" className="tile-title !text-base"><TileIcon i={PlaneTakeoff} />Departures by month</h2><p className="mt-1 text-xs text-muted">{total} active trips start in the next {months} months. Select a bar to see those bookings.</p></div>
            <div className="flex gap-1" role="group" aria-label="Time range">
              {[6, 12].map((n) => <Link key={n} href={`/dashboard?${new URLSearchParams({ range: String(n), ...(mapParams.view === 'onroute' && { map: 'onroute' }), ...(mapParams.region && { region: mapParams.region }) })}`} aria-current={months === n ? 'true' : undefined} className={`chip ${months === n ? 'chip-accent' : ''}`}>Next {n} months</Link>)}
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
    </div>
  )
}
