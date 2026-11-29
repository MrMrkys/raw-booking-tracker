import { ChevronLeft } from 'lucide-react'
import Link from 'next/link'
import { fmtBothZones, fmtDateTime, leadName } from '@/lib/format'
import { fieldLabel } from '@/lib/history-text'
import { serviceClient } from '@/lib/backup-run'
import { updatesOn } from '@/lib/insightly-sync'
import { requirePerm } from '@/lib/session'

/**
 * Temporary check page while the Insightly sync settles in (owner, 29 Nov 2026): every opportunity the webhook or the
 * daily catch-up received, what it did, and to which booking. All staff can see it (owner, 29 Nov). The audit log is
 * admin-only, so only its Insightly rows are read here with the server key; they hold ids, field names and reasons, never client data.
 */
type Ev = { id: number; at: string; event_type: string; detail: Record<string, unknown> }
const RESULT: Record<string, { label: string; tone: string }> = {
  created: { label: 'New booking', tone: 'chip-ok' },
  added_traveller: { label: 'Traveller added', tone: 'chip-ok' },
  updated: { label: 'Updated', tone: 'chip-accent' },
  would_update: { label: 'Would update (dry run)', tone: 'chip-warn' },
  unchanged: { label: 'No change', tone: '' },
  dry_run: { label: 'Dry run', tone: '' },
  skipped: { label: 'Skipped', tone: '' },
  failed: { label: 'Failed', tone: 'chip-bad' },
}
const SHOW = [['all', 'All'], ['new', 'New bookings'], ['updates', 'Updates'], ['skipped', 'Skipped'], ['failed', 'Failed']] as const
const inShow = (show: string, r: string) =>
  show === 'all' || (show === 'new' && (r === 'created' || r === 'added_traveller')) || (show === 'updates' && (r === 'updated' || r === 'would_update' || r === 'unchanged'))
  || show === r

export default async function InsightlyActivity({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { sb } = await requirePerm('bookings.read')
  const sp = await searchParams
  const show = SHOW.some(([k]) => k === sp.show) ? sp.show! : 'all'
  const { data } = await serviceClient().from('audit_events').select('id,at,event_type,detail').in('event_type', ['insightly_intake', 'insightly_sweep']).order('at', { ascending: false }).limit(300)
  const events = (data ?? []) as Ev[]
  const intake = events.filter((e) => e.event_type === 'insightly_intake')
  const sweeps = events.filter((e) => e.event_type === 'insightly_sweep')
  type Bk = { id: string; trip_code: string | null; travellers: { first_name: string; surname: string; is_lead: boolean; position: number }[] }
  const SEL = 'id,trip_code,travellers(first_name,surname,is_lead,position)'
  const ids = [...new Set(intake.map((e) => e.detail.booking).filter((v): v is string => typeof v === 'string'))]
  const { data: bks } = ids.length ? await sb.from('bookings').select(SEL).in('id', ids) : { data: [] }
  const booking = new Map(((bks ?? []) as Bk[]).map((b) => [b.id, b]))
  // A booking that is gone was either merged (its passenger now sits on another booking) or deleted in the app.
  const gone = [...new Set(intake.filter((e) => typeof e.detail.booking === 'string' && !booking.has(e.detail.booking as string) && e.detail.opportunity != null).map((e) => Number(e.detail.opportunity)))]
  const { data: moved } = gone.length ? await sb.from('travellers').select('insightly_id,booking_id').in('insightly_id', gone) : { data: [] }
  const mergedInto = new Map(((moved ?? []) as { insightly_id: number; booking_id: string }[]).map((t) => [Number(t.insightly_id), t.booking_id]))
  const more = [...new Set([...mergedInto.values()])].filter((id) => !booking.has(id))
  if (more.length) { const { data } = await sb.from('bookings').select(SEL).in('id', more); for (const b of (data ?? []) as Bk[]) booking.set(b.id, b) }
  const rows = intake.filter((e) => inShow(show, String(e.detail.result ?? '')))
  const count = (k: string) => intake.filter((e) => inShow(k, String(e.detail.result ?? ''))).length
  const lastSweep = sweeps[0]

  return (
    <div className="grid gap-4">
      <div><Link href="/bookings?view=insightly" className="btn !min-h-9 inline-flex items-center gap-1"><ChevronLeft size={16} aria-hidden />New from Insightly</Link></div>
      <header className="grid gap-1">
        <h1 className="text-xl font-semibold">Insightly activity</h1>
        <p className="text-sm text-muted">Every opportunity Insightly sent, newest first, and what the app did with it. Temporary, while the automation is checked.</p>
      </header>
      <section className="tile grid sm:grid-cols-3 gap-3 text-sm" aria-label="Status">
        <div><p className="tile-label">Updates to existing bookings</p><p className="font-medium">{updatesOn() ? 'On: applied' : 'Dry run: logged only, nothing changed'}</p></div>
        <div><p className="tile-label">Last message from Insightly</p><p className="font-medium">{intake[0] ? fmtDateTime(intake[0].at) : 'None yet'}</p></div>
        <div><p className="tile-label">Last daily catch-up</p>
          <p className="font-medium">{lastSweep ? (lastSweep.detail.failed ? `Failed ${fmtDateTime(lastSweep.at)}` : `${fmtDateTime(lastSweep.at)}: ${Number(lastSweep.detail.handled ?? 0)} handled`) : 'Not run yet'}</p></div>
      </section>
      <nav aria-label="Show" className="seg glass flex-wrap max-sm:grid max-sm:grid-cols-2">
        {SHOW.map(([k, label]) => (
          <Link key={k} href={k === 'all' ? '/admin/insightly' : `/admin/insightly?show=${k}`} aria-current={show === k ? 'page' : undefined} className="seg-item max-sm:justify-between">
            {label}<span className="seg-count">{count(k)}</span>
          </Link>
        ))}
      </nav>
      <div className="tile !p-0 overflow-x-auto">
        <table className="stack-table w-full">
          <thead><tr><th className="th">When</th><th className="th">Result</th><th className="th">Booking</th><th className="th">Details</th><th className="th">Opportunity</th></tr></thead>
          <tbody>
            {rows.map((e) => {
              const d = e.detail
              const r = RESULT[String(d.result)] ?? { label: String(d.result ?? 'Unknown'), tone: '' }
              const b = typeof d.booking === 'string' ? booking.get(d.booking) : undefined
              const into = !b && d.opportunity != null && mergedInto.has(Number(d.opportunity)) ? booking.get(mergedInto.get(Number(d.opportunity))!) : undefined
              const fields = Array.isArray(d.fields) ? (d.fields as string[]) : []
              return (
                <tr key={e.id} className="row-hover">
                  <td className="td whitespace-nowrap text-sm" title={fmtBothZones(e.at)}>{fmtDateTime(e.at)}<span className="block text-xs text-muted">{d.via === 'sweep' ? 'Daily catch-up' : 'Webhook'}</span></td>
                  <td className="td"><span className={`chip ${r.tone}`}>{r.label}</span></td>
                  <td className="td stack-full">{b
                    ? <Link href={`/bookings/${b.id}`} className="font-medium underline-offset-2 hover:underline">{leadName(b)}<span className="text-muted font-normal"> · {b.trip_code}</span></Link>
                    : typeof d.booking === 'string' ? (into
                      ? <span className="text-muted">Merged into <Link href={`/bookings/${into.id}`} className="underline underline-offset-2">{leadName(into)} · {into.trip_code}</Link></span>
                      : <span className="text-muted">Deleted in the app</span>)
                    : <span className="text-muted">None</span>}</td>
                  <td className="td text-sm stack-full">
                    {fields.length > 0 && <span>{fields.map(fieldLabel).join(', ')}</span>}
                    {d.reason != null && <span>{String(d.reason)}</span>}
                    {d.error != null && <span className="text-bad">{String(d.error)}</span>}
                    {!!Number(d.checks) && <span className="block text-xs text-muted">{Number(d.checks)} thing{Number(d.checks) === 1 ? '' : 's'} flagged for staff to check</span>}
                    {!fields.length && d.reason == null && d.error == null && !Number(d.checks) && <span className="text-muted">—</span>}
                  </td>
                  <td className="td font-mono text-xs">{d.opportunity != null ? String(d.opportunity) : ''}</td>
                </tr>
              )
            })}
            {!rows.length && <tr><td className="td text-muted" colSpan={5}>Nothing here yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
