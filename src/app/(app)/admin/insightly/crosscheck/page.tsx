import { ChevronLeft } from 'lucide-react'
import Link from 'next/link'
import { serviceClient } from '@/lib/backup-run'
import { fmtDateTime } from '@/lib/format'
import { fieldLabel, valueText } from '@/lib/history-text'
import { crmUrl } from '@/lib/insightly'
import { kept, type Diff } from '@/lib/insightly-crosscheck'
import { requirePerm } from '@/lib/session'
import { applyBooking, applyReady, checkNext, recheckAll } from './actions'
import { Runner } from './Runner'

export const maxDuration = 60

/**
 * Temporary (owner, 7 Dec 2026): the bookings from the old sheets checked against the Insightly opportunity each traveller
 * was mapped to. Checking reads Insightly only. Apply links each traveller and updates the booking by the sync rules.
 */
type Row = { traveller_id: string; booking_id: string; opportunity_id: number; booking_opp: boolean; checked_at: string | null; diffs: Diff[]; checks: string[]; hold: string | null; error: string | null; applied_at: string | null; applied_fields: string[] | null }
type Bk = { id: string; vt_ref: string | null; trip_code: string | null; travellers: { id: string; first_name: string; surname: string; is_lead: boolean }[] }
const SHOW = [['diffs', 'With differences'], ['held', 'Held for a person'], ['errors', 'Failed'], ['same', 'No differences'], ['applied', 'Applied'], ['all', 'All']] as const

export default async function CrossCheck({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { sb } = await requirePerm('admin.settings')
  const sp = await searchParams
  const show = SHOW.some(([k]) => k === sp.show) ? sp.show! : 'diffs'
  const svc = serviceClient()
  const { data } = await svc.from('insightly_crosscheck').select('*').order('booking_id').order('booking_opp', { ascending: false })
  const rows = (data ?? []) as Row[]
  const ids = [...new Set(rows.map((r) => r.booking_id))]
  const [{ data: bks }, { data: users }] = await Promise.all([
    ids.length ? svc.from('bookings').select('id,vt_ref,trip_code,travellers(id,first_name,surname,is_lead)').in('id', ids) : Promise.resolve({ data: [] }),
    sb.from('app_users').select('id,display_name,email'),
  ])
  const booking = new Map(((bks ?? []) as Bk[]).map((b) => [b.id, b]))
  const names = new Map(((users ?? []) as { id: string; display_name: string | null; email: string }[]).map((u) => [u.id, u.display_name || u.email]))
  const groups = ids.map((id) => ({ id, b: booking.get(id), rows: rows.filter((r) => r.booking_id === id) }))
  const is = {
    applied: (g: typeof groups[0]) => g.rows.every((r) => r.applied_at),
    held: (g: typeof groups[0]) => !is.applied(g) && g.rows.some((r) => r.hold),
    errors: (g: typeof groups[0]) => g.rows.some((r) => r.error),
    diffs: (g: typeof groups[0]) => !is.applied(g) && g.rows.some((r) => r.diffs?.length),
    same: (g: typeof groups[0]) => !is.applied(g) && g.rows.every((r) => r.checked_at && !r.diffs?.length && !r.hold && !r.error),
    all: () => true,
  }
  const pick = is[show as keyof typeof is]
  const list = groups.filter(pick)
  const checked = rows.filter((r) => r.checked_at).length
  const ready = groups.filter((g) => !is.applied(g) && g.rows.every((r) => r.checked_at && !r.hold && !r.error)).length

  return (
    <div className="grid gap-4">
      <div><Link href="/admin/insightly" className="btn !min-h-9 inline-flex items-center gap-1"><ChevronLeft size={16} aria-hidden />Insightly activity</Link></div>
      <header className="grid gap-1">
        <h1 className="text-xl font-semibold">Insightly cross-check</h1>
        <p className="text-sm text-muted">Bookings from the old sheets, checked against the Insightly opportunity of each traveller. Checking only reads Insightly. Apply links each traveller to Insightly and updates the booking by the sync rules: Insightly wins on its fields, a blank never clears, and every change shows in the booking&apos;s history.</p>
      </header>
      <section className="tile grid sm:grid-cols-4 gap-3 text-sm" aria-label="Progress">
        <div><p className="tile-label">Travellers checked</p><p className="font-medium">{checked} of {rows.length}</p></div>
        <div><p className="tile-label">Bookings ready to apply</p><p className="font-medium">{ready}</p></div>
        <div><p className="tile-label">Held for a person</p><p className="font-medium">{groups.filter(is.held).length}</p></div>
        <div><p className="tile-label">Bookings applied</p><p className="font-medium">{groups.filter(is.applied).length} of {groups.length}</p></div>
      </section>
      <div className="flex flex-wrap gap-3 items-center">
        <Runner label={checked < rows.length ? 'Check against Insightly' : 'All checked'} run={checkNext} disabled={checked >= rows.length} />
        <Runner label={`Apply ${ready} ready bookings`} run={applyReady} disabled={!ready || checked < rows.length} />
        <form action={recheckAll}><button className="btn">Check again from the start</button></form>
      </div>
      <nav aria-label="Show" className="seg glass flex-wrap max-sm:grid max-sm:grid-cols-2">
        {SHOW.map(([k, label]) => (
          <Link key={k} href={`/admin/insightly/crosscheck?show=${k}`} aria-current={show === k ? 'page' : undefined} className="seg-item max-sm:justify-between">
            {label}<span className="seg-count">{groups.filter(is[k as keyof typeof is]).length}</span>
          </Link>
        ))}
      </nav>
      <div className="tile !p-0 overflow-x-auto">
        <table className="stack-table w-full">
          <thead><tr><th className="th">Booking</th><th className="th">Differences (tracker → Insightly)</th><th className="th">State</th></tr></thead>
          <tbody>
            {list.map((g) => {
              const lead = g.b?.travellers.find((t) => t.is_lead) ?? g.b?.travellers[0]
              const who = (tid: string) => { const t = g.b?.travellers.find((x) => x.id === tid); return t ? `${t.first_name} ${t.surname}` : 'Traveller' }
              const held = is.held(g) || is.errors(g)
              return (
                <tr key={g.id} className="row-hover align-top">
                  <td className="td stack-full">
                    <Link href={`/bookings/${g.id}`} className="font-medium underline-offset-2 hover:underline">{lead ? `${lead.first_name} ${lead.surname}` : 'Booking'}</Link>
                    <span className="block text-xs text-muted">{g.b?.vt_ref ?? 'No VT ref'} · {g.b?.trip_code}</span>
                  </td>
                  <td className="td text-sm stack-full">
                    {g.rows.map((r) => (
                      <div key={r.traveller_id} className="mb-2">
                        <span className="text-xs text-muted">{who(r.traveller_id)} · <a href={`${crmUrl()}/details/Opportunity/${r.opportunity_id}`} target="_blank" rel="noopener noreferrer" className="underline">{r.opportunity_id}</a>{r.booking_opp ? ' (booking fields)' : ''}</span>
                        {(r.diffs ?? []).map((d) => (
                          <span key={d.field} className={`block ${kept(d) ? "text-muted line-through" : ""}`} title={kept(d) ? "Kept: the tracker value stays" : undefined}>{fieldLabel(d.field)}: {valueText(d.field.replace(/^traveller\./, ''), d.app, (id) => names.get(id))} → {valueText(d.field.replace(/^traveller\./, ''), d.insightly, (id) => names.get(id))}{kept(d) && " (kept)"}</span>
                        ))}
                        {r.checked_at && !r.diffs?.length && !r.hold && !r.error && <span className="block text-muted">No differences</span>}
                        {!r.checked_at && <span className="block text-muted">Not checked yet</span>}
                        {r.hold && <span className="block text-warn">Held: {r.hold}</span>}
                        {r.error && <span className="block text-bad">{r.error}</span>}
                        {(r.checks ?? []).map((c) => <span key={c} className="block text-xs text-muted">Check: {c}</span>)}
                        {r.applied_at && <span className="block text-xs text-muted">{r.applied_fields?.includes('link_only') ? 'Linked only' : 'Applied'} {fmtDateTime(r.applied_at)}</span>}
                      </div>
                    ))}
                  </td>
                  <td className="td">
                    {is.applied(g) ? <span className="chip chip-ok">Applied</span> : held ? (
                      <form action={applyBooking} className="grid gap-1">
                        <input type="hidden" name="booking" value={g.id} />
                        <span className="chip chip-warn">Held</span>
                        <button name="mode" value="apply" className="btn !min-h-8 text-sm">Apply anyway</button>
                        <button name="mode" value="link" className="btn !min-h-8 text-sm">Link only</button>
                      </form>
                    ) : <span className="chip">Ready</span>}
                  </td>
                </tr>
              )
            })}
            {!list.length && <tr><td className="td text-muted" colSpan={3}>Nothing here.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
