import { Plus } from 'lucide-react'
import Link from 'next/link'
import { DestinationBar, DestinationComingSoon } from '@/components/DestinationBar'
import { getDestination } from '@/lib/destination'
import { CHECKLIST, STATUS_LABEL, VIEWS, type ViewKey } from '@/lib/domain'
import { fetchBookings, fetchRefs } from '@/lib/data'
import { fmtDate, leadName, todayISO } from '@/lib/format'
import { filterBookings, type ListParams } from '@/lib/list'
import { outstandingItems, paymentState } from '@/lib/outstanding'
import { requireUser } from '@/lib/session'

const PAGE = 50
type SP = Record<string, string | undefined>
const PAYMENT = { awaiting_deposit: 'Awaiting deposit', deposit_paid: 'Deposit paid', paid_in_full: 'Paid in full' }

export default async function Bookings({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const { sb, me, perms } = await requireUser()
  const dest = await getDestination()
  if (dest !== 'camino') {
    return (
      <div className="grid gap-4">
        <h1 className="text-xl font-semibold">Bookings</h1>
        <DestinationBar path="/bookings" dest={dest} />
        <DestinationComingSoon dest={dest} what="Bookings" />
      </div>
    )
  }
  const today = todayISO()
  const [everything, { routes, users }] = await Promise.all([fetchBookings(sb), fetchRefs(sb)])
  const all = everything.filter((b) => b.destination === dest)
  const params: ListParams = { ...sp, view: sp.view && VIEWS.some((v) => v.key === sp.view) ? (sp.view as ViewKey) : undefined }
  const rows = filterBookings(all, params, { today, userId: me.id })
  const page = Math.max(1, Number(sp.page) || 1)
  const shown = rows.slice((page - 1) * PAGE, page * PAGE)
  const routeName = new Map(routes.map((r) => [r.id, r.name]))
  const userName = new Map(users.map((u) => [u.id, u.display_name]))
  const link = (p: number) => {
    const q = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== 'page') as [string, string][])
    q.set('page', String(p))
    return `/bookings?${q}`
  }
  const active = params.view ?? 'all'
  const ctx = { today, userId: me.id }
  const counts = Object.fromEntries(VIEWS.map((v) => [v.key, filterBookings(all, { view: v.key }, ctx).length]))
  const viewHref = (k: string) => {
    const q = new URLSearchParams(Object.entries(sp).filter(([key, v]) => v && key !== 'page' && key !== 'view') as [string, string][])
    q.set('view', k)
    return `/bookings?${q}`
  }

  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 flex-wrap">
        <h1 className="text-xl font-semibold">Bookings</h1>
        <div className="flex items-center gap-4">
          <p className="text-muted">{rows.length} shown</p>
          {perms.has('bookings.write') && <Link href="/bookings/new/camino" className="btn btn-primary"><Plus size={16} aria-hidden />New booking</Link>}
        </div>
      </div>

      <div className="mt-4"><DestinationBar path="/bookings" dest={dest} /></div>

      <nav aria-label="Booking views" className="mt-3 flex gap-1 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--glass-border)] bg-[var(--glass)] p-1 [scrollbar-width:thin]">
        {VIEWS.map((v) => {
          const on = v.key === active
          return (
            <Link key={v.key} href={viewHref(v.key)} aria-current={on ? 'page' : undefined}
              className={`shrink-0 inline-flex items-center gap-2 min-h-10 px-3 rounded-[var(--radius-md)] text-sm whitespace-nowrap transition-colors ${on ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-semibold' : 'text-muted hover:text-ink hover:bg-[var(--hover)]'}`}>
              {v.label}
              <span className={`rounded-full px-1.5 text-xs tabular-nums ${on ? 'bg-[var(--accent-ink)]/20' : 'bg-[var(--hover)]'}`}>{counts[v.key]}</span>
            </Link>
          )
        })}
      </nav>

      <form method="get" className="card mt-4 p-3 grid gap-3 grid-cols-2 md:grid-cols-4 lg:grid-cols-6 items-end">
        <input type="hidden" name="view" value={active} />
        <div className="col-span-2">
          <label className="label" htmlFor="q">Search name, VT reference or trip code</label>
          <input id="q" name="q" defaultValue={sp.q} className="input" />
        </div>
        <Select name="route" label="Route" value={sp.route} options={routes.map((r) => [r.id, r.name])} />
        <Select name="status" label="Status" value={sp.status} blank="Active" options={[...Object.entries(STATUS_LABEL).filter(([k]) => k !== 'active'), ['any', 'Any']]} />
        <Select name="sales" label="Sales agent" value={sp.sales} options={users.map((u) => [u.id, u.display_name])} />
        <Select name="ops" label="Ops owner" value={sp.ops} options={users.map((u) => [u.id, u.display_name])} />
        <Select name="payment" label="Payment" value={sp.payment} options={Object.entries(PAYMENT)} />
        <Select name="checklist" label="Outstanding" value={sp.checklist} options={[['outstanding', 'Anything outstanding'], ['vt_ref', 'Awaiting VT reference'], ...CHECKLIST.map((c) => [c.key, c.label] as [string, string])]} />
        <div><label className="label" htmlFor="from">Trip start from</label><input id="from" type="date" name="from" defaultValue={sp.from} className="input" /></div>
        <div><label className="label" htmlFor="to">Trip start to</label><input id="to" type="date" name="to" defaultValue={sp.to} className="input" /></div>
        <div className="flex gap-2"><button className="btn btn-primary">Apply</button><Link href={`/bookings?view=${active}`} className="btn">Clear</Link></div>
      </form>

      <div className="card card-strong mt-4 overflow-x-auto">
        <table className="w-full">
          <thead><tr>
            <th className="th">Client</th><th className="th">VT ref</th><th className="th">Route</th><th className="th">Trip start</th>
            <th className="th">Sales / Ops</th><th className="th">Payment</th><th className="th">Outstanding</th>
          </tr></thead>
          <tbody>
            {shown.map((b) => {
              const open = outstandingItems(b, today)
              const due = open.filter((o) => o.due)
              return (
                <tr key={b.id} className="row-hover">
                  <td className="td">
                    <Link href={`/bookings/${b.id}`} className="font-medium underline-offset-2 hover:underline">{leadName(b)}</Link>
                    {b.travellers.length > 1 && <span className="text-muted"> +{b.travellers.length - 1}</span>}
                    {b.may_contact === 'no' && <span className="chip chip-bad ml-2">Do not contact</span>}
                    {b.needs_review && <span className="chip chip-warn ml-2">From Insightly: check</span>}
                    {b.status !== 'active' && <span className="chip ml-2">{STATUS_LABEL[b.status]}</span>}
                  </td>
                  <td className="td font-mono text-xs">{b.vt_ref ?? <span className="chip chip-warn">Awaiting</span>}</td>
                  <td className="td">{routeName.get(b.route_id)}</td>
                  <td className="td whitespace-nowrap">{fmtDate(b.trip_start_date)}</td>
                  <td className="td text-muted">{userName.get(b.sales_agent_id) ?? ''}{b.ops_owner_id ? ` / ${userName.get(b.ops_owner_id)}` : ''}</td>
                  <td className="td"><span className={`chip ${paymentState(b) === 'paid_in_full' ? 'chip-ok' : ''}`}>{PAYMENT[paymentState(b)]}</span></td>
                  <td className="td">
                    {due.length ? <span className="chip chip-warn" title={due.map((d) => d.label).join(', ')}>{due.length} due</span> : <span className="text-muted">{open.length ? `${open.length} not yet due` : 'None'}</span>}
                  </td>
                </tr>
              )
            })}
            {!shown.length && <tr><td className="td text-muted" colSpan={7}>No bookings match. {all.length === 0 && 'Add one with New booking, or ask an admin to import a sheet.'}</td></tr>}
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

function Select({ name, label, value, options, blank = 'Any' }: { name: string; label: string; value?: string; options: (readonly [string, string] | [string, string])[]; blank?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <select id={name} name={name} defaultValue={value ?? ''} className="input">
        <option value="">{blank}</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  )
}
