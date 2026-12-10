import { ChevronDown, ChevronLeft, ChevronRight, Compass } from 'lucide-react'
import Link from 'next/link'
import { DestinationBar } from '@/components/DestinationBar'
import { FilterDateRange, FilterGroup, FilterSelect, ListToolbar, NewButton } from '@/components/ListToolbar'
import { destinationLabel, destinationName, parseListDest, requireDestination } from '@/lib/destination'
import { CHECKLIST, isCurrent, ITEM_TODO, STATUS_LABEL, VIEWS, type ViewKey } from '@/lib/domain'
import { fetchBookings, fetchLeads, fetchRefs } from '@/lib/data'
import { fmtDate, fmtDateTime, leadName, todayISO } from '@/lib/format'
import { defaultView, filterBookings, pickFilters, type ListParams } from '@/lib/list'
import { BulkBar } from '@/components/BulkBar'
import { reassignSelected } from '@/app/(app)/admin/reassign/actions'
import { isUrgent, outstandingItems, paymentState } from '@/lib/outstanding'
import { requireUser } from '@/lib/session'

const PAGE = 50
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
type SP = Record<string, string | undefined>
const PAYMENT = { awaiting_deposit: 'Awaiting deposit', deposit_paid: 'Deposit paid', paid_in_full: 'Paid in full' }

export default async function Bookings({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const { sb, me, perms } = await requireUser()
  const dest = await requireDestination('/bookings')
  const view = parseListDest(sp.dest) // read-only look at all destinations or one other; never touches the dest cookie
  const keep = (href: string) => (view ? `${href}${href.includes('?') ? '&' : '?'}dest=${view}` : href)
  const today = todayISO()
  const here = '/bookings' + (Object.entries(sp).filter(([, v]) => v).length ? '?' + new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString() : '')
  const [all, { routes, users }, leads] = await Promise.all([fetchBookings(sb, view === 'all' ? undefined : view ?? dest), fetchRefs(sb), fetchLeads(sb)])
  const ctx = { today, userId: me.id, leads }

  // Month quick filter: ?month=YYYY-MM shows every booking starting in that month, whatever the view tab.
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? '') ? sp.month : undefined
  const q = (sp.q ?? '').trim()
  const validView = sp.view && VIEWS.some((v) => v.key === sp.view) ? (sp.view as ViewKey) : undefined
  const filters = pickFilters(sp)
  const filterCount = Object.keys(filters).length
  const active: ViewKey | undefined = validView ?? (month ? undefined : defaultView(q, filterCount))
  const range = month ? { from: `${month}-01`, to: `${month}-${String(new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()).padStart(2, '0')}` } : {}
  const params: ListParams = { ...sp, ...range, ...(sp.from ? { from: sp.from } : {}), ...(sp.to ? { to: sp.to } : {}), view: active }
  const rows = filterBookings(all, params, ctx)
  const page = Math.max(1, Number(sp.page) || 1)
  const shown = rows.slice((page - 1) * PAGE, page * PAGE)
  const routeName = new Map(routes.map((r) => [r.id, r.name]))
  const userName = new Map(users.map((u) => [u.id, u.display_name]))
  const canBulk = perms.has('admin.reassign') && !view
  const people = users.filter((u) => u.active && u.role).map((u) => ({ id: u.id, name: u.display_name }))
  const link = (p: number) => {
    const qs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== 'page') as [string, string][])
    qs.set('page', String(p))
    return `/bookings?${qs}`
  }
  const counts = Object.fromEntries(VIEWS.map((v) => [v.key, filterBookings(all, { ...filters, q, view: v.key }, ctx).length]))
  // The search and every filter stay on when the view, month or year changes; only Clear takes them off.
  const href = (p: Record<string, string>, f = filters) => keep(`/bookings?${new URLSearchParams({ ...p, ...(q ? { q } : {}), ...f })}`)
  const viewHref = (k: string) => href({ view: k })
  // A month is its own date range, so it takes the place of the From and To filters.
  const monthFilters = pickFilters({ ...filters, from: undefined, to: undefined })

  const upcoming = all.filter((b) => isCurrent(b.status) && b.trip_start_date >= today).map((b) => b.trip_start_date).sort()[0]
  const year = Number(/^\d{4}$/.test(sp.year ?? '') ? sp.year : month ? month.slice(0, 4) : (upcoming ?? today).slice(0, 4))
  const perMonth = Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`
    return { key, label: MONTHS[i], n: filterBookings(all, { ...monthFilters, q }, ctx).filter((b) => b.trip_start_date.startsWith(key)).length }
  })
  const thisMonth = today.slice(0, 7)

  return (
    <div>
      <ListToolbar title="Opportunities" action="/bookings" q={sp.q} searchLabel="Search name, VT reference or trip code" placeholder="Search name, VT reference or trip code" activeFilters={filterCount}
          hidden={{ view: validView, month, dest: sp.dest, fix: sp.fix }}
          newButton={perms.has('bookings.write') && !view ? <NewButton href="/bookings/new/camino" label="New booking" /> : undefined}>
          <div className="grid gap-x-8 gap-y-5 md:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <FilterGroup title="Trip" className="md:col-span-2 xl:col-span-1">
              <FilterSelect name="route" label="Route" value={sp.route} options={routes.filter((r) => view === 'all' || r.destination === (view ?? dest)).map((r) => [r.id, view === 'all' ? `${r.name} · ${destinationLabel(r.destination)}` : r.name] as const)} />
              <FilterSelect name="status" label="Status" value={sp.status} blank="Open and WON" options={[...Object.entries(STATUS_LABEL), ['any', 'Any']] as [string, string][]} />
              <FilterDateRange label="Trip starts" from={sp.from} to={sp.to} className="col-span-2" />
            </FilterGroup>
            <FilterGroup title="People">
              <FilterSelect name="sales" label="Sales agent" value={sp.sales} options={users.map((u) => [u.id, u.display_name] as const)} className="col-span-2" />
              <FilterSelect name="ops" label="Ops owner" value={sp.ops} options={users.map((u) => [u.id, u.display_name] as const)} className="col-span-2" />
            </FilterGroup>
            <FilterGroup title="Progress">
              <FilterSelect name="payment" label="Payment" value={sp.payment} options={Object.entries(PAYMENT)} className="col-span-2" />
              <FilterSelect name="checklist" label="Outstanding" value={sp.checklist} options={[['outstanding', 'Anything outstanding'], ['vt_ref', ITEM_TODO.vt_ref], ...CHECKLIST.map((c) => [c.key, c.todo] as [string, string])]} className="col-span-2" />
            </FilterGroup>
          </div>
          <div className="mt-4 pt-3 border-t border-line flex items-center justify-end gap-2">
            {filterCount > 0 && <span className="mr-auto text-sm text-muted">{filterCount} filter{filterCount === 1 ? '' : 's'} on · <span className="tabular-nums">{rows.length}</span> booking{rows.length === 1 ? '' : 's'}</span>}
            <Link href={keep('/bookings')} className="btn">Clear</Link><button className="btn btn-primary">Apply</button>
          </div>
        </ListToolbar>
        {filterCount > 0 && <p className="mt-2 text-sm text-muted"><span className="tabular-nums">{rows.length}</span> booking{rows.length === 1 ? '' : 's'} match these filters{active ? ` in ${VIEWS.find((v) => v.key === active)?.label}` : ''}</p>}


      {/* One line: which destination, which year, which month. The whole year is always visible, so the chosen month is never scrolled out of sight. */}
      <div className="seg glass mt-3 flex-col xl:flex-row xl:items-stretch" role="group" aria-label="Destination and departures by month">
        <div className="flex shrink-0 items-center justify-between gap-1 xl:pr-2 xl:border-r xl:border-[var(--glass-border)]">
          <a href={`/destinations?back=${encodeURIComponent('/bookings')}`} title="Change destination" aria-label={`${view ? 'Viewing' : 'Working on'} ${view === 'all' ? 'All destinations' : destinationName(view ?? dest)}. Change destination`} className="seg-item !px-3 !gap-2 !text-ink font-semibold">
            <Compass size={17} aria-hidden className="text-accent" />{view === 'all' ? 'All destinations' : destinationName(view ?? dest)}{view && <span className="font-normal text-muted">(view only)</span>}<ChevronDown size={15} aria-hidden className="text-muted" />
          </a>
          <span className="flex items-center gap-1 pl-2 border-l border-[var(--glass-border)]">
            <Link href={href({ year: String(year - 1) })} aria-label={`Show ${year - 1}`} className="seg-item !px-2.5"><ChevronLeft size={16} aria-hidden /></Link>
            <span className="px-1 text-base font-semibold tabular-nums" aria-live="polite">{year}</span>
            <Link href={href({ year: String(year + 1) })} aria-label={`Show ${year + 1}`} className="seg-item !px-2.5"><ChevronRight size={16} aria-hidden /></Link>
          </span>
        </div>
        <nav aria-label={`Months of ${year}`} className="grid grow grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1">
          {perMonth.map((m) => {
            const on = m.key === month
            return (
              <Link key={m.key} href={href({ month: m.key }, monthFilters)} aria-current={on ? 'page' : undefined} title={`${m.n} departing in ${m.label} ${year}`}
                data-strong={m.key >= thisMonth && m.n > 0 ? '' : undefined} data-today={m.key === thisMonth ? '' : undefined}
                className="seg-item !px-1 !gap-1.5 text-[13px] tracking-wide">
                {m.label.toUpperCase()}{m.n > 0 && <span className="seg-count">{m.n}</span>}
              </Link>
            )
          })}
        </nav>
      </div>

      <nav aria-label="Booking views" className="seg glass mt-3 flex-wrap max-sm:grid max-sm:grid-cols-2">
        {VIEWS.map((v) => {
          const on = v.key === active
          return (
            <Link key={v.key} href={viewHref(v.key)} aria-current={on ? 'page' : undefined} className="seg-item max-sm:justify-between max-sm:whitespace-normal max-sm:text-left max-sm:min-h-11">
              {v.label}<span className="seg-count">{counts[v.key]}</span>
            </Link>
          )
        })}
      </nav>

      {active === 'mine' && (() => {
        // My bookings starts at today. Trips that already departed are folded away behind one link, not mixed into the work.
        const departed = filterBookings(all, { ...filters, q, view: 'mine', past: '1' }, ctx).length - counts.mine
        const qs = (past: boolean) => href({ view: 'mine', ...(past ? { past: '1' } : {}) })
        if (sp.past) return <p className="mt-3 text-sm text-muted">Showing trips that have already departed too. <Link href={qs(false)} className="underline text-accent">Hide departed trips</Link></p>
        return departed > 0 ? <p className="mt-3 text-sm text-muted">Showing trips from today. <Link href={qs(true)} className="underline text-accent">Show {departed} departed trip{departed === 1 ? '' : 's'}</Link></p> : null
      })()}

      <div className="tile !p-0 mt-4 overflow-x-auto">
        {canBulk && <BulkBar action={reassignSelected} people={people} ret={here} />}
        <table className="stack-table w-full">
          <thead><tr>
            {canBulk && <th className="th w-10"><span className="sr-only">Select</span></th>}
            <th className="th">Client</th><th className="th">VT ref</th><th className="th">Route</th><th className="th">Trip start</th>
            <th className="th">Sales / Ops</th><th className="th">Payment</th><th className="th">Outstanding</th>
          </tr></thead>
          <tbody>
            {shown.map((b) => {
              const open = outstandingItems(b, today, leads)
              const due = open.filter((o) => o.due)
              return (
                <tr key={b.id} className="row-hover">
                  {canBulk && <td className="td max-md:order-first"><input type="checkbox" form="bulk" name="booking" value={b.id} aria-label={`Select ${leadName(b)}`} className="size-4 mt-0.5 cursor-pointer" /></td>}
                  <td className="td stack-full max-md:!basis-auto max-md:!flex-1">
                    <Link href={`/bookings/${b.id}?ret=${encodeURIComponent(here)}`} className="font-medium underline-offset-2 hover:underline">{leadName(b)}</Link>
                    {b.travellers.length > 1 && <span className="text-muted"> +{b.travellers.length - 1}</span>}
                    {b.needs_review && <span className="chip chip-warn ml-2">From Insightly: check</span>}
                    {b.status !== 'won' && <span className="chip ml-2">{STATUS_LABEL[b.status]}</span>}
                    {b.trip_start_date < today && <span className="chip ml-2">Departed</span>}
                    {active === 'insightly' && b.created_at && <span className="block text-xs text-muted">Added {fmtDateTime(b.created_at)}</span>}
                  </td>
                  <td className="td font-mono text-xs">{b.vt_ref ?? <span className={`chip font-sans ${isUrgent(b.trip_start_date, today) ? 'chip-warn' : ''}`}>Awaiting</span>}</td>
                  <td className="td">{routeName.get(b.route_id)}</td>
                  <td className="td whitespace-nowrap max-md:font-medium">{fmtDate(b.trip_start_date)}</td>
                  <td className="td text-muted max-md:order-last max-md:basis-full">{(b.sales_agent_id && userName.get(b.sales_agent_id)) || 'No sales agent'}{b.ops_owner_id ? ` / ${userName.get(b.ops_owner_id)}` : ''}</td>
                  <td className="td"><span className={`chip ${paymentState(b) === 'paid_in_full' ? 'chip-ok' : ''}`}>{PAYMENT[paymentState(b)]}</span></td>
                  <td className="td">
                    {due.length ? <span className={`chip !whitespace-normal ${isUrgent(b.trip_start_date, today) ? 'chip-warn' : 'text-ink'}`} title={due.map((d) => d.label).join(', ')}>{due[0].label}{due.length > 1 ? ` +${due.length - 1}` : ''}<span className="sr-only"> due: {due.map((d) => d.label).join(', ')}</span></span> : <span className="text-muted">{open.length ? `${open.length} not yet due` : 'None'}</span>}
                  </td>
                </tr>
              )
            })}
            {!shown.length && <tr><td className="td empty" colSpan={canBulk ? 8 : 7}>{all.length === 0 ? 'No bookings yet. Add one with New booking.' : <>No bookings match this view. <Link href={keep('/bookings?view=all')} className="underline text-accent">Show all bookings</Link></>}</td></tr>}
          </tbody>
        </table>
      </div>

      {rows.length > PAGE && (
        <nav aria-label="Pages" className="mt-4 flex items-center gap-3">
          {page > 1 && <Link className="btn" href={link(page - 1)}>Previous</Link>}
          <span className="text-muted">Page {page} of {Math.ceil(rows.length / PAGE)}</span>
          {page * PAGE < rows.length && <Link className="btn" href={link(page + 1)}>Next</Link>}
        </nav>
      )}
    </div>
  )
}
