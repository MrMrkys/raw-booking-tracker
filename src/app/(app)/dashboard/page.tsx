import { ClientMap } from '@/components/ClientMap'
import { DashboardDestination } from '@/components/DashboardDestination'
import { DashboardViews } from '@/components/DashboardViews'
import { HelpLink } from '@/components/HelpLink'
import { AlertTriangle, Banknote, CalendarClock, ClipboardList, ListTodo, MapPinned, MessageSquareWarning, PlaneTakeoff, Wrench } from 'lucide-react'
import Link from 'next/link'
import { clientsOf, mapBookings, parseMapView } from '@/lib/client-map'
import { fetchBookings, fetchLeads, fetchRefs } from '@/lib/data'
import { CHECKLIST, defaultStatus, isCurrent, isOpenItem, ITEM_TODO, SUPPLIER_STATUS } from '@/lib/domain'
import { fmtDate, fmtMoney, leadName, plural, todayISO } from '@/lib/format'
import { isUrgent, outstandingItems, paymentState, URGENT_DAYS } from '@/lib/outstanding'
import { destinationLabel, destinationName, getChosenDestination, isDestination } from '@/lib/destination'
import { filterBookings } from '@/lib/list'
import { dashHref, type DashView, groupKeyOf, linked, listHref, parseScope, rankGroups } from '@/lib/dashboard'
import { requireUser } from '@/lib/session'
import type { Booking } from '@/lib/types'

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')
const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const money = (n: number) => fmtMoney(Math.round(n)).replace(/\.00$/, '')
const count = (n: number, one: string) => plural(n, one).replace(String(n), n.toLocaleString('en-AU'))
const pax = (b: Booking) => b.pax_count ?? b.travellers.length
/** Sale value of a booking: net price per person (or price less discount) times travellers. */
const value = (b: Booking) => ((b.net_price_pp ?? (b.price_pp != null ? b.price_pp - (b.discount_pp ?? 0) : 0)) || 0) * pax(b)
const SUPPLIERS = CHECKLIST.filter((c) => c.kind === 'supplier')
// One blue, fainter the less is done; red only for cancelled.
const SUPPLIER_TONE: Record<string, string> = { complete: 'var(--accent)', almost_complete: 'var(--accent-mid)', pending_confirmation: 'var(--accent-low)', cancelled: 'var(--bad)', not_applicable: 'var(--line-strong)' }

type Task = { assigned_to: string; due_date: string; status: 'og' | 'done' | 'problem' }
type Issue = { contact_date: string; resolved_date: string | null; handled_by: string | null }
type IconT = typeof AlertTriangle
const seeAll = 'text-sm underline text-accent max-sm:min-h-11 max-sm:inline-flex max-sm:items-center'

function TileIcon({ i: I, warn }: { i: IconT; warn?: boolean }) {
  return <span className={`grid size-8 shrink-0 place-items-center rounded-[var(--radius-md)] ${warn ? 'bg-warn-soft text-warn' : 'bg-accent-soft text-accent'}`}><I size={17} aria-hidden /></span>
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string; map?: string; q?: string; scope?: string }> }) {
  const { range, map, q, scope: scopeParam } = await searchParams
  const chosen = await getChosenDestination()
  const scope = chosen ? parseScope(scopeParam) : 'all' // nothing chosen yet: every destination
  const all = scope === 'all'
  const mapView = parseMapView(map)
  const months = range === '6' ? 6 : 12
  const { sb, me, perms } = await requireUser()
  const today = todayISO()
  // Counts and links match the lists they open: the chosen destination, or every destination when scope=all (read-only, the cookie is untouched).
  const dest = chosen ?? 'camino' // only read when one is chosen
  const taskQ = sb.from('tasks').select('assigned_to,due_date,status')
  const issueQ = sb.from('complaints').select('contact_date,resolved_date,handled_by')
  const [allBookings, { routes: allRoutes }, leads, taskRes, issueRes] = await Promise.all([fetchBookings(sb), fetchRefs(sb), fetchLeads(sb),
    (chosen ? taskQ.eq('destination', dest) : taskQ).neq('status', 'done').limit(2000),
    (all ? issueQ : issueQ.eq('destination', dest)).is('resolved_date', null).limit(2000),
  ])
  // One fetch for all destinations feeds the client map and the All view; otherwise the tiles keep to the chosen destination.
  const bookings = all ? allBookings : allBookings.filter((b) => b.destination === dest)
  const routes = all ? allRoutes : allRoutes.filter((r) => r.destination === dest)
  const tasks = ((taskRes.data ?? []) as Task[]).filter((t) => t.status !== 'done')
  const issues = ((issueRes.data ?? []) as Issue[]).filter((i) => !i.resolved_date)
  const ctx = { today, userId: me.id, leads }
  const mapState = { range, map: mapView === 'onroute' ? 'onroute' : undefined, q }
  const routeName = new Map(routes.map((r) => [r.id, r.name]))

  // Forward book: current (Open or WON) bookings whose trip has not started. Most tiles look at these.
  const forward = bookings.filter((b) => isCurrent(b.status) && b.trip_start_date >= today)
  const open = new Map(forward.map((b) => [b.id, outstandingItems(b, today, leads)]))
  const attention = filterBookings(bookings, { view: 'attention' }, ctx).sort((a, b) => a.trip_start_date.localeCompare(b.trip_start_date))
  const withDue = attention.map((b) => ({ b, due: (open.get(b.id) ?? outstandingItems(b, today, leads)).filter((o) => o.due), urgent: isUrgent(b.trip_start_date, today) })).filter((x) => x.due.length)
  // Two groups, so the work that cannot wait is not mixed with the work that can: trips starting within 14 days, then the rest.
  const groups = [
    { id: 'urgent', title: `Starting within ${URGENT_DAYS} days`, empty: `Nothing due on trips starting in the next ${URGENT_DAYS} days.`, rows: withDue.filter((x) => x.urgent), href: listHref({ view: 'attention', from: today, to: addDays(today, URGENT_DAYS) }, scope) },
    { id: 'later', title: 'Coming up', empty: 'Nothing due on later trips.', rows: withDue.filter((x) => !x.urgent), href: listHref({ view: 'attention', from: addDays(today, URGENT_DAYS + 1) }, scope) },
  ]
  const PER_GROUP = 5

  // At a glance
  const in30 = forward.filter((b) => b.trip_start_date <= addDays(today, 30))
  const link = (p: Parameters<typeof linked>[1]) => linked(bookings, p, ctx, scope)
  const departing = link({ view: 'next30' })
  const paymentsDue = link({ view: 'awaiting', from: today })
  const needs = link({ view: 'attention' })
  const deposits = link({ view: 'all', from: today, payment: 'awaiting_deposit' })
  const balances = link({ view: 'all', from: today, payment: 'deposit_paid' })
  // Issues have no list across destinations, so in the All view they are a count without a link. Tasks always keep to the chosen destination.
  const allSub = 'Across all destinations. Pick a destination to see the list.'
  const overdueTasks = tasks.filter((t) => t.due_date < today)
  const staleIssues = issues.filter((i) => i.contact_date <= addDays(today, -7))
  const urgent = groups[0].rows.length
  const payments = [
    { id: 'deposits', title: 'Deposits to collect', note: 'Trips still waiting for a deposit.', empty: 'No deposits to collect.', state: 'awaiting_deposit', ...deposits },
    { id: 'balances', title: 'Balances to collect', note: 'Deposit paid, final payment still to come.', empty: 'No balances to collect.', state: 'deposit_paid', ...balances },
  ].map((p) => ({ ...p, rows: forward.filter((b) => paymentState(b) === p.state).sort((a, z) => a.trip_start_date.localeCompare(z.trip_start_date)).slice(0, 8) }))
  // Always in sight, whichever view is open.
  const counts = [
    { label: 'Client issues', n: issues.length, title: all ? allSub : `${staleIssues.length} open over 7 days`, href: all ? undefined : '/complaints', icon: MessageSquareWarning, hot: !all && staleIssues.length > 0 },
    { label: all && chosen ? `Overdue tasks, ${destinationName(dest)}` : 'Overdue tasks', n: overdueTasks.length, title: `${tasks.length} open in all`, href: '/tasks', icon: ListTodo, hot: overdueTasks.length > 0 },
  ]

  // Next departures: trips starting in the next 30 days, with how ready each trip is (share of checklist items closed).
  const firstStart = forward.reduce<string | null>((m, b) => (m === null || b.trip_start_date < m ? b.trip_start_date : m), null)
  const soon = [...in30].sort((a, z) => a.trip_start_date.localeCompare(z.trip_start_date)).slice(0, 6).map((b) => {
    const closed = CHECKLIST.filter((c) => !isOpenItem(c.kind, b.checklist_items.find((i) => i.item === c.key)?.status ?? defaultStatus(c.kind))).length
    return { b, ready: Math.round((closed / CHECKLIST.length) * 100), days: Math.round((Date.parse(b.trip_start_date) - Date.parse(today)) / 86_400_000) }
  })

  // Due by type: every due item across the forward book, grouped by what it is.
  const byType = new Map<string, { label: string; n: number }>()
  for (const items of open.values()) for (const o of items) if (o.due) {
    const key = o.key.startsWith('addon') ? 'addon' : o.key
    const label = key === 'addon' ? 'Confirm add-ons' : (ITEM_TODO[key] ?? o.label)
    byType.set(key, { label, n: (byType.get(key)?.n ?? 0) + 1 })
  }
  byType.delete('vt_ref') // shown under Data to fix
  const types = [...byType.entries()].sort((a, z) => z[1].n - a[1].n).slice(0, 8)
  const typePeak = Math.max(1, ...types.map(([, t]) => t.n))
  // The list's checklist filter matches every open item, the tile only due ones, so a type links only when both counts agree.
  const listFilter = new Set<string>(CHECKLIST.map((c) => c.key))
  const typeHref = (key: string, n: number) => { if (!listFilter.has(key)) return null; const l = link({ view: 'all', from: today, checklist: key }); return l.n === n ? l.href : null }

  // Supplier readiness for trips in the next 60 days.
  const next60 = forward.filter((b) => b.trip_start_date <= addDays(today, 60))
  const supplier = SUPPLIERS.map((c) => {
    const counts = Object.keys(SUPPLIER_STATUS).map((s) => ({ s, n: next60.filter((b) => (b.checklist_items.find((i) => i.item === c.key)?.status ?? defaultStatus(c.kind)) === s).length })).filter((x) => x.n)
    return { c, counts, done: counts.find((x) => x.s === 'complete')?.n ?? 0 }
  })

  // Sales across the forward book, for the Departures by month header and legend.
  const salesTotal = forward.reduce((s, b) => s + value(b), 0)
  const bookedThisMonth = forward.filter((b) => (b.date_booked ?? '').slice(0, 7) === today.slice(0, 7)).length
  // One group per destination (All view) or route; counted over the forward book so each legend count equals its list.
  const groupsBy = rankGroups([...new Set(forward.map((b) => groupKeyOf(b, scope)))].map((key) => {
    const rows = forward.filter((b) => groupKeyOf(b, scope) === key)
    return { key, n: rows.length, value: rows.reduce((s, b) => s + value(b), 0) }
  }))
  const groupName = (key: string) => (all ? destinationLabel(key) : routeName.get(key) ?? key)
  const groupHref = (key: string) => (all ? (isDestination(key) ? listHref({ view: 'all', from: today }, scope, key) : null) : listHref({ view: 'all', from: today, route: key }, scope))

  // Data to fix: records that make the other numbers wrong.
  const fixes = [
    { label: ITEM_TODO.vt_ref, ...link({ view: 'all', from: today, checklist: 'vt_ref' }) },
    { label: 'From Insightly: check', ...link({ view: 'all', from: today, fix: 'review' }) },
    { label: 'No Ops owner', ...link({ view: 'all', from: today, fix: 'noops' }) },
    { label: 'Passenger count differs from travellers', ...link({ view: 'all', from: today, fix: 'pax' }) },
  ]

  // Departures per month for active bookings; the first month is the current one.
  const [y0, m0] = today.split('-').map(Number)
  const slots = Array.from({ length: months }, (_, i) => {
    const idx = m0 - 1 + i, y = y0 + Math.floor(idx / 12), m = (idx % 12) + 1
    const from = `${y}-${pad(m)}-01`, to = `${y}-${pad(m)}-${pad(new Date(y, m, 0).getDate())}`
    return { y, m, from, to, label: `${MONTH[m - 1]} ${String(y).slice(2)}`, rows: bookings.filter((b) => isCurrent(b.status) && b.trip_start_date >= from && b.trip_start_date <= to) }
  })
  const peak = Math.max(1, ...slots.map((s) => s.rows.length))
  const total = slots.reduce((n, s) => n + s.rows.length, 0)
  // The split behind a bar, largest first: "Italy 4, Japan 2".
  const split = (rows: Booking[]) => rankGroups([...new Set(rows.map((b) => groupKeyOf(b, scope)))].map((key) => ({ key, n: rows.filter((b) => groupKeyOf(b, scope) === key).length })))
    .shown.map((x) => `${groupName(x.key)} ${x.n}`).join(', ')
  const href = (s: (typeof slots)[number]) => listHref({ view: 'all', from: s.from, to: s.to }, scope)

  const attentionPanel = <>
        <section aria-labelledby="att" className="tile lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="att" className="tile-title !text-base"><TileIcon i={AlertTriangle} warn />Needs attention</h2>
            {needs.n > 0 && <Link href={needs.href} className={seeAll}>See all {needs.n}</Link>}
          </div>
          <p className="mt-1 text-xs text-muted">Trips not yet started with something due. Orange: the trip starts within {URGENT_DAYS} days.</p>
          {groups.map((g) => !g.rows.length ? <p key={g.id} className="mt-3 text-sm text-muted">{g.empty}</p> : (
            <div key={g.id} className="mt-3" role="group" aria-labelledby={`att-${g.id}`}>
              <div className="flex items-baseline justify-between gap-2">
                <h3 id={`att-${g.id}`} className="tile-label">{g.title} <span className="tabular-nums">({g.rows.length})</span></h3>
                {g.rows.length > PER_GROUP && <Link href={g.href} className="text-xs underline text-accent">See all {g.rows.length}</Link>}
              </div>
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
            </div>
          ))}
        </section>
        <section aria-labelledby="types" className="tile lg:col-span-4">
          <h2 id="types" className="tile-title !text-base"><TileIcon i={ClipboardList} />Due by type</h2>
          <p className="mt-1 text-xs text-muted">Due items across every trip not yet started.</p>
          <ul className="mt-3 grid gap-1">
            {types.map(([key, t]) => {
              const row = <><span className="flex items-baseline justify-between gap-3"><span className="truncate">{t.label}</span><span className="tabular-nums font-semibold">{t.n}</span></span><span aria-hidden className="h-1.5 rounded-full bg-[var(--tile-inset)] overflow-hidden"><span className="block h-full rounded-full bg-accent" style={{ width: `${(t.n / typePeak) * 100}%` }} /></span></>
              const cls = 'grid gap-1 text-sm -mx-1.5 px-1.5 py-1.5 rounded-[var(--radius-sm)]'
              const href = typeHref(key, t.n)
              return <li key={key}>{href ? <Link href={href} className={`${cls} row-hover`}>{row}</Link> : <span className={cls}>{row}</span>}</li>
            })}
            {!types.length && <li className="text-muted">Nothing due.</li>}
          </ul>
        </section>
  </>
  const departuresPanel = <>
        <section aria-labelledby="soon" className="tile lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="soon" className="tile-title !text-base"><TileIcon i={CalendarClock} />Next departures</h2>
            {departing.n > 0 && <Link href={departing.href} className={seeAll}>See all {departing.n}</Link>}
          </div>
          <p className="mt-1 text-xs text-muted">The next 6 trips within 30 days. Ready: share of the {CHECKLIST.length} checklist items closed; orange days: within {URGENT_DAYS} days.</p>
          {soon.length ? (
            <ul className="mt-2 grid">
              {soon.map(({ b, ready, days }) => (
                <li key={b.id} className="border-t border-line first:border-t-0">
                  <Link href={`/bookings/${b.id}`} className="row-hover -mx-2 px-2 py-2.5 rounded-[var(--radius-md)] grid grid-cols-[3.25rem_minmax(0,1fr)_5.5rem] gap-3 items-center">
                    <span className={`tile-inset !p-1 text-center leading-tight ${days <= URGENT_DAYS ? '!bg-warn-soft text-warn' : ''}`}><b className="block tabular-nums">{days}</b><span className="text-[11px] text-muted">{days === 1 ? 'day' : 'days'}</span></span>
                    <span className="min-w-0"><span className="block font-medium truncate">{leadName(b)} <span className="text-muted font-normal">· {pax(b)} pax</span></span><span className="block text-xs text-muted truncate">{routeName.get(b.route_id)}</span></span>
                    <span className="grid gap-1 text-right">
                      <span className={`text-sm font-semibold tabular-nums ${ready < 60 && days <= URGENT_DAYS ? 'text-warn' : ''}`}>{ready}% ready</span>
                      <span aria-hidden className="h-1.5 rounded-full bg-line-strong overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${ready}%`, background: ready < 60 && days <= URGENT_DAYS ? 'var(--warn)' : 'var(--accent)' }} /></span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">{firstStart ? `Nothing departs in the next 30 days. Next trip: ${fmtDate(firstStart)}.` : 'No upcoming trips.'}</p>}
        </section>
        <section aria-labelledby="sup" className="tile lg:col-span-6">
          <h2 id="sup" className="tile-title !text-base"><TileIcon i={Wrench} />Suppliers, next 60 days</h2>
          {!next60.length ? <p className="mt-3 text-muted">No trips in the next 60 days.</p> : <>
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
          </>}
        </section>
        <section aria-labelledby="dep" className="tile lg:col-span-12">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 id="dep" className="tile-title !text-base"><TileIcon i={PlaneTakeoff} />Departures by month</h2><p className="mt-1 text-xs text-muted">{total} active trips start in the next {months} months. Select a bar to see those bookings.</p></div>
            <span className="text-right"><span className="block text-xl font-bold tabular-nums leading-none">{money(salesTotal)}</span><span className="text-xs text-muted">{bookedThisMonth} booked this month</span></span>
            <div className="flex gap-1" role="group" aria-label="Time range">
              {[6, 12].map((n) => <Link key={n} href={dashHref({ ...mapState, view: 'departures', range: String(n), scope })} aria-current={months === n ? 'true' : undefined} className={`chip max-sm:min-h-11 ${months === n ? 'chip-accent' : ''}`}>Next {n} months</Link>)}
            </div>
          </div>
          <div className="mt-5 flex items-end gap-2 h-56 border-b border-line" role="list" aria-label="Departures per month">
            {slots.map((s) => (
              <div key={s.from} role="listitem" className="flex-1 min-w-0 h-full flex flex-col justify-end items-stretch">
                <span className="text-center text-xs tabular-nums mb-1">{s.rows.length || ''}</span>
                <Link href={href(s)} aria-label={`${s.label}: ${s.rows.length} departures${s.rows.length ? `. ${split(s.rows)}` : ''}`} title={`${s.label}: ${s.rows.length} departures${s.rows.length ? `\n${split(s.rows)}` : ''}`}
                  className="rounded-t-md outline-offset-2 hover:opacity-80" style={{ height: `${(s.rows.length / peak) * 100}%`, minHeight: s.rows.length ? 4 : 0, background: s === slots[0] ? 'var(--accent)' : 'var(--accent-mid)' }} />
              </div>
            ))}
          </div>
          <div className="flex gap-2 mt-1" aria-hidden>{slots.map((s) => <span key={s.from} className={`flex-1 min-w-0 text-center text-[11px] truncate ${s === slots[0] ? 'font-semibold text-accent' : 'text-muted'}`}>{s.label}</span>)}</div>
          <ul className="mt-4 grid sm:grid-cols-2 xl:grid-cols-3 gap-x-6 text-sm" aria-label={all ? 'Upcoming trips by destination' : 'Upcoming trips by route'}>
            {groupsBy.shown.map((x) => {
              const to = groupHref(x.key), cls = 'flex items-baseline gap-3 border-t border-line py-1.5 max-sm:min-h-11'
              const body = <><span className="min-w-0 grow truncate" title={groupName(x.key)}>{groupName(x.key)}</span><span className="text-muted tabular-nums whitespace-nowrap">{x.n} booking{x.n === 1 ? '' : 's'}</span><span className="font-medium tabular-nums whitespace-nowrap">{money(x.value)}</span></>
              return <li key={x.key}>{to ? <Link href={to} className={`${cls} row-hover`}>{body}</Link> : <span className={cls}>{body}</span>}</li>
            })}
            {groupsBy.other && <li className="flex items-baseline gap-3 border-t border-line py-1.5 text-muted"><span className="grow">Other</span><span className="tabular-nums">{groupsBy.other.n} bookings</span></li>}
          </ul>
        </section>
  </>
  const paymentsPanel = <>
        {payments.map((p) => (
          <section key={p.id} aria-labelledby={p.id} className="tile lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id={p.id} className="tile-title !text-base"><TileIcon i={Banknote} />{p.title}</h2>
              {p.n > 0 && <Link href={p.href} className={seeAll}>See all {p.n}</Link>}
            </div>
            <p className="mt-1 text-xs text-muted">{p.note} Soonest trip first; orange: it starts within {URGENT_DAYS} days.</p>
            {p.rows.length ? (
              <ul className="mt-2 grid">
                {p.rows.map((b) => (
                  <li key={b.id} className="border-t border-line first:border-t-0">
                    <Link href={`/bookings/${b.id}`} className="row-hover -mx-2 px-2 py-2.5 rounded-[var(--radius-md)] grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 items-baseline">
                      <span className={`tabular-nums text-sm ${isUrgent(b.trip_start_date, today) ? 'text-warn font-semibold' : 'text-muted'}`}>{fmtDate(b.trip_start_date)}</span>
                      <span className="min-w-0"><span className="block font-medium truncate">{leadName(b)} <span className="text-muted font-normal">· {pax(b)} pax</span></span><span className="block text-xs text-muted truncate">{routeName.get(b.route_id)}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-muted">{p.empty}</p>}
          </section>
        ))}
  </>
  const fixPanel = (
        <section aria-labelledby="fix" className="tile lg:col-span-12">
          <h2 id="fix" className="tile-title !text-base"><TileIcon i={AlertTriangle} />Data to fix</h2>
          <p className="mt-1 text-xs text-muted">Trips not yet started with missing or conflicting details.</p>
          <ul className="mt-2 grid">
            {fixes.map((f) => (
              <li key={f.label} className="border-t border-line first:border-t-0">
                <Link href={f.href} className="row-hover -mx-2 px-2 py-2 rounded-[var(--radius-md)] flex items-center justify-between gap-3">
                  <span>{f.label}</span><span className={`chip tabular-nums ${f.n ? 'chip-warn' : ''}`}>{f.n}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
  )
  const mapPanel = <ClientMap bookings={allBookings} routes={allRoutes} today={today} view={mapView} range={range} q={q} scope={scope} focus={all ? null : dest} canFixEndDates={perms.has('admin.settings')} />

  const view = (key: DashView, label: string, I: IconT, n: number, sub: string, panel: React.ReactNode, warn = false) => ({
    key, label, n, sub, panel, warn, icon: <I size={16} aria-hidden className={warn ? 'text-warn' : 'text-accent'} />,
    // One per view, so choosing a destination comes back to the same view.
    destination: <DashboardDestination dest={dest} scope={scope} hrefs={{ one: dashHref({ ...mapState, view: key }), all: dashHref({ ...mapState, view: key, scope: 'all' }) }} />,
  })
  return (
    <DashboardViews
      title={<h1 className="page-title">Dashboard <HelpLink topic="dashboard" label="Dashboard" /></h1>}
      aside={
        <ul className="sm:ml-auto flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {counts.map((c) => {
            const body = <><c.icon size={16} aria-hidden className={c.hot ? 'text-warn' : 'text-accent'} />{c.label} <b className={`tabular-nums ${c.hot ? 'text-warn' : ''}`}>{c.n}</b></>
            const cls = 'inline-flex min-h-11 sm:min-h-9 items-center gap-1.5'
            return <li key={c.label}>{c.href ? <Link href={c.href} title={c.title} className={`${cls} underline-offset-2 hover:underline`}>{body}</Link> : <span title={c.title} className={cls}>{body}</span>}</li>
          })}
        </ul>
      }
      views={[
        view('map', 'Client map', MapPinned, mapBookings(bookings, 'won', today).reduce((t, b) => t + clientsOf(b), 0), 'clients', mapPanel),
        view('departures', 'Departures', PlaneTakeoff, departing.n, `in 30 days · ${plural(in30.reduce((t, b) => t + pax(b), 0), 'traveller')}`, departuresPanel),
        view('payments', 'Payments to collect', Banknote, paymentsDue.n, `${count(deposits.n, 'deposit')} · ${count(balances.n, 'balance')}`, paymentsPanel),
        view('attention', 'Needs attention', AlertTriangle, needs.n, `${urgent} within ${URGENT_DAYS} days`, attentionPanel, urgent > 0),
        view('fix', 'Data to fix', Wrench, fixes.reduce((t, f) => t + f.n, 0), 'details to fix', fixPanel),
      ]}
    />
  )
}
