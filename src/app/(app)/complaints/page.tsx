import Link from 'next/link'
import { DestinationBar, DestinationComingSoon } from '@/components/DestinationBar'
import { FilterGrid, FilterSelect, ListToolbar, NewButton } from '@/components/ListToolbar'
import { IconLink, IconSubmit } from '@/components/IconActions'
import { VtRefField } from '@/components/VtRefField'
import { destinationName, requireDestination } from '@/lib/destination'
import { fmtDate } from '@/lib/format'
import { CHANNEL_LABEL, HANDLERS, manilaToday } from '@/lib/issues'
import { requirePerm } from '@/lib/session'
import { createComplaint, deleteComplaint, setResolved, updateComplaint } from './actions'

type Row = { id: string; booking_id: string; client_name: string; contact_date: string; channel: keyof typeof CHANNEL_LABEL; summary: string; resolved_date: string | null; handled_by: string | null; destination: string;
  bookings: { vt_ref: string | null; trip_code: string | null } | null }

export default async function Complaints({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; booking?: string; show?: string; q?: string; new?: string; by?: string; channel?: string; edit?: string }> }) {
  const { error, saved, booking, show = 'open', q = '', new: isNew, by = '', channel = '', edit } = await searchParams
  const { sb, me, perms } = await requirePerm('bookings.read')
  const canWrite = perms.has('bookings.write')
  const dest = await requireDestination('/complaints')
  if (dest !== 'camino') return <div className="grid gap-4"><h1 className="text-xl font-semibold">Client issues</h1><DestinationBar path="/complaints" dest={dest} /><DestinationComingSoon dest={dest} what="Client issues" /></div>
  const [{ data }, { data: prefill }] = await Promise.all([
    sb.from('complaints').select('*, bookings(vt_ref,trip_code)').eq('destination', dest).order('contact_date', { ascending: false }).limit(500),
    booking ? sb.from('bookings').select('id,vt_ref').eq('id', booking).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const ref = (b: Row['bookings']) => b?.vt_ref || b?.trip_code || 'No reference'
  const everyRow = (data ?? []) as Row[]
  const editing = canWrite && edit ? everyRow.find((r) => r.id === edit) : undefined
  let rows = everyRow
  if (show === 'open') rows = rows.filter((r) => !r.resolved_date)
  if (show === 'resolved') rows = rows.filter((r) => r.resolved_date)
  if ((HANDLERS as readonly string[]).includes(by)) rows = rows.filter((r) => r.handled_by === by)
  if (channel in CHANNEL_LABEL) rows = rows.filter((r) => r.channel === channel)
  const filterCount = (show !== 'open' ? 1 : 0) + (by ? 1 : 0) + (channel ? 1 : 0)
  const needle = q.trim().toLowerCase()
  if (needle) rows = rows.filter((r) => `${r.client_name} ${ref(r.bookings)} ${r.summary}`.toLowerCase().includes(needle))

  return (
    <div className="grid gap-4">
      <ListToolbar title="Client issues" action="/complaints" q={q} searchLabel="Search client, VT reference or summary" placeholder="Search client, VT reference or summary" activeFilters={filterCount}
        newButton={canWrite ? <NewButton href="/complaints?new=1" label="Log a client issue" /> : undefined}>
        <FilterGrid>
          <FilterSelect name="show" label="Status" value={show} blank={null} options={[['open', 'Open'], ['resolved', 'Resolved'], ['all', 'All']]} />
          <FilterSelect name="by" label="Handled by" value={by} options={HANDLERS.map((h) => [h, h] as const)} />
          <FilterSelect name="channel" label="Contacted by" value={channel} options={Object.entries(CHANNEL_LABEL)} />
          <div className="flex gap-2"><button className="btn btn-primary">Apply</button><Link href="/complaints" className="btn">Clear</Link></div>
        </FilterGrid>
      </ListToolbar>
      <DestinationBar path="/complaints" dest={dest} />
      {error && <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{error}</p>}
      {saved && <p role="status" className="chip chip-ok !rounded-md !px-3 !py-2 !text-sm">{saved}</p>}

      {canWrite && (isNew || booking) && (
        <section id="new" aria-label="Log a client issue" className="card card-strong p-4">
          <h2 className="font-semibold">Log a client issue</h2>
          <form action={createComplaint} className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-3">
            <div className="col-span-2 md:col-span-3"><label className="label" htmlFor="vt_ref">VT reference of the booking (itinerary)</label>
              <VtRefField defaultValue={prefill?.vt_ref ?? ''} required={!(prefill && !prefill.vt_ref)} />
              {prefill && !prefill.vt_ref && <><input type="hidden" name="booking_id" value={prefill.id} /><p className="text-xs text-muted mt-1">This booking has no VT reference yet, so it is linked directly.</p></>}</div>
            <div><label className="label" htmlFor="client_name">Client name (blank = lead traveller)</label><input id="client_name" name="client_name" className="input" /></div>
            <div><label className="label" htmlFor="contact_date">Contact date</label><input id="contact_date" name="contact_date" type="date" required defaultValue={manilaToday()} className="input" /></div>
            <div><label className="label" htmlFor="channel">Contacted by</label>
              <select id="channel" name="channel" required defaultValue="" className="input"><option value="" disabled>Choose</option>{Object.entries(CHANNEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="col-span-2 md:col-span-3"><label className="label" htmlFor="summary">Issue summary</label><textarea id="summary" name="summary" rows={3} required maxLength={4000} className="input" /></div>
            <div><label className="label" htmlFor="handled_by">Handled by</label>
              <select id="handled_by" name="handled_by" required defaultValue="" className="input"><option value="" disabled>Choose</option>{HANDLERS.map((h) => <option key={h} value={h}>{h}</option>)}</select></div>
            <div><label className="label" htmlFor="resolved_date">Resolved date (when resolved)</label><input id="resolved_date" name="resolved_date" type="date" className="input" /></div>
            <div className="flex items-end gap-2"><button className="btn btn-primary">Log issue</button><Link href="/complaints" className="btn">Cancel</Link></div>
          </form>
        </section>
      )}

      {editing && (
        <section id="edit" aria-label="Edit client issue" className="card card-strong p-4">
          <h2 className="font-semibold">Edit issue for {editing.client_name} ({ref(editing.bookings)})</h2>
          <form action={updateComplaint.bind(null, editing.id)} className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-3">
            <div><label className="label" htmlFor="e_client">Client name</label><input id="e_client" name="client_name" defaultValue={editing.client_name} required className="input" /></div>
            <div><label className="label" htmlFor="e_date">Contact date</label><input id="e_date" name="contact_date" type="date" defaultValue={editing.contact_date} required className="input" /></div>
            <div><label className="label" htmlFor="e_channel">Contacted by</label><select id="e_channel" name="channel" defaultValue={editing.channel} className="input">{Object.entries(CHANNEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="col-span-2 md:col-span-3"><label className="label" htmlFor="e_summary">Issue summary</label><textarea id="e_summary" name="summary" defaultValue={editing.summary} rows={3} required maxLength={4000} className="input" /></div>
            <div><label className="label" htmlFor="e_by">Handled by</label><select id="e_by" name="handled_by" defaultValue={editing.handled_by ?? ''} className="input"><option value="" disabled>Choose</option>{HANDLERS.map((h) => <option key={h} value={h}>{h}</option>)}</select></div>
            <div><label className="label" htmlFor="e_res">Resolved date (blank = open)</label><input id="e_res" name="resolved_date" type="date" defaultValue={editing.resolved_date ?? ''} className="input" /></div>
            <div className="flex items-end gap-2"><button className="btn btn-primary">Save</button><Link href="/complaints" className="btn">Cancel</Link></div>
          </form>
        </section>
      )}

      <div className="card overflow-x-auto">
        <table className="stack-table w-full text-sm">
          <thead><tr><th className="th">Itinerary</th><th className="th">Client</th><th className="th">Contact</th><th className="th">Issue</th><th className="th">Handled by</th><th className="th">Resolved</th>{canWrite && <th className="th text-right">Actions</th>}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="row-hover">
                <td className="td whitespace-nowrap"><Link href={`/bookings/${r.booking_id}?tab=issues`} className="underline text-accent">{ref(r.bookings)}</Link><br /><span className="text-xs text-muted">{destinationName(r.destination as 'camino')}</span></td>
                <td className="td">{r.client_name}</td>
                <td className="td whitespace-nowrap">{fmtDate(r.contact_date)}<br /><span className="text-muted text-xs">{CHANNEL_LABEL[r.channel]}</span></td>
                <td className="td stack-full min-w-64">
                  <p className="whitespace-pre-wrap break-words">{r.summary}</p>
                </td>
                <td className="td whitespace-nowrap">{r.handled_by ?? <span className="text-muted">Not recorded</span>}</td>
                <td className="td whitespace-nowrap">{r.resolved_date ? <span className="chip chip-ok">{fmtDate(r.resolved_date)}</span> : <span className="chip chip-warn">Open</span>}</td>
                {canWrite && (
                  <td className="td whitespace-nowrap">
                    <div className="flex items-center justify-end gap-0.5">
                      <form action={setResolved.bind(null, r.id, !r.resolved_date)}>
                        <IconSubmit label={r.resolved_date ? 'Reopen issue' : 'Mark resolved'} icon={r.resolved_date ? 'reopen' : 'resolve'} tone={r.resolved_date ? undefined : 'ok'} />
                      </form>
                      <IconLink href={`/complaints?edit=${r.id}#edit`} label="Edit issue" icon="edit" />
                      <form action={deleteComplaint.bind(null, r.id)}>
                        <IconSubmit label="Delete issue" icon="delete" tone="bad" confirm="Delete this client issue? This cannot be undone." />
                      </form>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {!rows.length && <tr><td className="td text-muted" colSpan={canWrite ? 7 : 6}>No issues to show.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
