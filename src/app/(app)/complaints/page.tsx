import { Plus } from 'lucide-react'
import Link from 'next/link'
import { DestinationBar, DestinationComingSoon } from '@/components/DestinationBar'
import { getDestination } from '@/lib/destination'
import { fetchRefs } from '@/lib/data'
import { fmtDate } from '@/lib/format'
import { CHANNEL_LABEL, manilaToday } from '@/lib/issues'
import { requirePerm } from '@/lib/session'
import { createComplaint, updateComplaint } from './actions'

type Row = { id: string; booking_id: string; client_name: string; contact_date: string; channel: keyof typeof CHANNEL_LABEL; summary: string; resolved_date: string | null; handled_by: string;
  bookings: { vt_ref: string | null; trip_code: string | null } | null }

export default async function Complaints({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; booking?: string; show?: string; q?: string; new?: string }> }) {
  const { error, saved, booking, show = 'open', q = '', new: isNew } = await searchParams
  const { sb, me, perms } = await requirePerm('bookings.read')
  const canWrite = perms.has('bookings.write')
  const dest = await getDestination()
  if (dest !== 'camino') return <div className="grid gap-4 max-w-6xl"><h1 className="text-xl font-semibold">Client issues</h1><DestinationBar path="/complaints" dest={dest} /><DestinationComingSoon dest={dest} what="Client issues" /></div>
  const { users } = await fetchRefs(sb)
  const staff = users.filter((u) => u.active && u.role)
  const [{ data }, { data: pick }] = await Promise.all([
    sb.from('complaints').select('*, bookings!inner(vt_ref,trip_code,destination)').eq('bookings.destination', dest).order('contact_date', { ascending: false }).limit(500),
    sb.from('bookings').select('id,vt_ref,trip_code,travellers(first_name,surname,is_lead)').eq('destination', dest).order('trip_start_date', { ascending: false }).limit(1000),
  ])
  const who = (id: string) => users.find((u) => u.id === id)?.display_name ?? 'Unknown'
  const ref = (b: Row['bookings']) => b?.vt_ref || b?.trip_code || 'No reference'
  let rows = (data ?? []) as Row[]
  if (show === 'open') rows = rows.filter((r) => !r.resolved_date)
  if (show === 'resolved') rows = rows.filter((r) => r.resolved_date)
  const needle = q.trim().toLowerCase()
  if (needle) rows = rows.filter((r) => `${r.client_name} ${ref(r.bookings)} ${r.summary}`.toLowerCase().includes(needle))
  const options = (pick ?? []).map((b) => {
    const t = ((b.travellers ?? []) as { first_name: string; surname: string; is_lead: boolean }[])
    const lead = t.find((x) => x.is_lead) ?? t[0]
    return { id: b.id as string, label: `${b.vt_ref || b.trip_code || 'No reference'} · ${lead ? `${lead.first_name} ${lead.surname}` : 'No traveller'}` }
  })
  const f = (k: string, label: string) => <Link href={`/complaints?show=${k}`} className={`chip ${show === k ? 'chip-warn' : ''}`}>{label}</Link>

  return (
    <div className="max-w-6xl grid gap-4">
      <div className="flex items-baseline justify-between gap-4 flex-wrap">
        <h1 className="text-xl font-semibold">Client issues</h1>
        <div className="flex items-center gap-4">
          <p className="text-muted">{rows.length} shown</p>
          {canWrite && <Link href="/complaints?new=1" className="btn btn-primary"><Plus size={16} aria-hidden />Log a client issue</Link>}
        </div>
      </div>
      <DestinationBar path="/complaints" dest={dest} />
      {error && <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{error}</p>}
      {saved && <p role="status" className="chip chip-ok !rounded-md !px-3 !py-2 !text-sm">{saved}</p>}

      {canWrite && (isNew || booking) && (
        <section id="new" aria-label="Log a client issue" className="card card-strong p-4">
          <h2 className="font-semibold">Log a client issue</h2>
          <form action={createComplaint} className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-3">
            <div className="col-span-2 md:col-span-3"><label className="label" htmlFor="booking_id">Booking (itinerary)</label>
              <select id="booking_id" name="booking_id" required defaultValue={booking ?? ''} className="input">
                <option value="" disabled>Choose by VT reference or client name</option>
                {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select></div>
            <div><label className="label" htmlFor="client_name">Client name (blank = lead traveller)</label><input id="client_name" name="client_name" className="input" /></div>
            <div><label className="label" htmlFor="contact_date">Contact date</label><input id="contact_date" name="contact_date" type="date" required defaultValue={manilaToday()} className="input" /></div>
            <div><label className="label" htmlFor="channel">Contacted by</label>
              <select id="channel" name="channel" required defaultValue="" className="input"><option value="" disabled>Choose</option>{Object.entries(CHANNEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="col-span-2 md:col-span-3"><label className="label" htmlFor="summary">Issue summary</label><textarea id="summary" name="summary" rows={3} required maxLength={4000} className="input" /></div>
            <div><label className="label" htmlFor="handled_by">Handled by</label>
              <select id="handled_by" name="handled_by" required defaultValue={me.id} className="input">{staff.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}</select></div>
            <div><label className="label" htmlFor="resolved_date">Resolved date (when resolved)</label><input id="resolved_date" name="resolved_date" type="date" className="input" /></div>
            <div className="flex items-end gap-2"><button className="btn btn-primary">Log issue</button><Link href="/complaints" className="btn">Cancel</Link></div>
          </form>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {f('open', 'Open')}{f('resolved', 'Resolved')}{f('all', 'All')}
        <form className="ml-auto"><input type="hidden" name="show" value={show} /><input name="q" defaultValue={q} placeholder="Search client, reference, summary" aria-label="Search issues" className="input !w-64" /></form>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr><th className="th">Itinerary</th><th className="th">Client</th><th className="th">Contact</th><th className="th">Issue</th><th className="th">Handled by</th><th className="th">Resolved</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="row-hover">
                <td className="td whitespace-nowrap"><Link href={`/bookings/${r.booking_id}?tab=issues`} className="underline text-accent">{ref(r.bookings)}</Link></td>
                <td className="td">{r.client_name}</td>
                <td className="td whitespace-nowrap">{fmtDate(r.contact_date)}<br /><span className="text-muted text-xs">{CHANNEL_LABEL[r.channel]}</span></td>
                <td className="td min-w-64">
                  <p className="whitespace-pre-wrap break-words">{r.summary}</p>
                  {canWrite && (
                    <details className="mt-2"><summary className="cursor-pointer text-xs text-muted">Edit or resolve</summary>
                      <form action={updateComplaint.bind(null, r.id)} className="mt-2 grid grid-cols-2 gap-2">
                        <input name="client_name" defaultValue={r.client_name} aria-label="Client name" className="input" required />
                        <input name="contact_date" type="date" defaultValue={r.contact_date} aria-label="Contact date" className="input" required />
                        <select name="channel" defaultValue={r.channel} aria-label="Contacted by" className="input">{Object.entries(CHANNEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                        <select name="handled_by" defaultValue={r.handled_by} aria-label="Handled by" className="input">{staff.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}</select>
                        <textarea name="summary" defaultValue={r.summary} rows={3} aria-label="Issue summary" className="input col-span-2" required />
                        <input name="resolved_date" type="date" defaultValue={r.resolved_date ?? ''} aria-label="Resolved date" className="input" />
                        <button className="btn btn-primary">Save</button>
                      </form>
                    </details>
                  )}
                </td>
                <td className="td whitespace-nowrap">{who(r.handled_by)}</td>
                <td className="td whitespace-nowrap">{r.resolved_date ? <span className="chip chip-ok">{fmtDate(r.resolved_date)}</span> : <span className="chip chip-warn">Open</span>}</td>
              </tr>
            ))}
            {!rows.length && <tr><td className="td text-muted" colSpan={6}>No issues to show.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
