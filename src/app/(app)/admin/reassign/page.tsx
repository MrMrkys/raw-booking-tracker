import { fetchRefs } from '@/lib/data'
import { STATUS_LABEL } from '@/lib/domain'
import { fmtDate, todayISO } from '@/lib/format'
import { isReassignField, isReassignScope, reassignCandidates, REASSIGN_FIELDS, REASSIGN_SCOPES } from '@/lib/reassign'
import { requirePerm } from '@/lib/session'
import { bulkReassign } from './actions'

type Row = { id: string; trip_code: string | null; trip_start_date: string; status: keyof typeof STATUS_LABEL; sales_agent_id: string | null; ops_owner_id: string | null; travellers: { first_name: string; surname: string; is_lead: boolean }[] }

export default async function Reassign({ searchParams }: { searchParams: Promise<{ field?: string; from?: string; scope?: string }> }) {
  const sp = await searchParams
  const { sb } = await requirePerm('admin.reassign')
  const { users } = await fetchRefs(sb)
  const field = isReassignField(sp.field) ? sp.field : 'sales_agent_id'
  const scope = isReassignScope(sp.scope) ? sp.scope : 'upcoming'
  const from = sp.from ?? ''
  let rows: Row[] = []
  if (from) {
    let q = sb.from('bookings').select('id,trip_code,trip_start_date,status,sales_agent_id,ops_owner_id,travellers(first_name,surname,is_lead)')
    q = from === 'none' ? q.is(field, null) : q.eq(field, from)
    const { data } = await q.limit(5000)
    rows = reassignCandidates((data ?? []) as Row[], field, from === 'none' ? null : from, scope, todayISO())
  }
  const name = (id: string | null) => users.find((u) => u.id === id)?.display_name ?? 'Nobody'
  const targets = users.filter((u) => u.active && u.role && u.id !== from)
  const lead = (b: Row) => { const t = b.travellers.find((x) => x.is_lead) ?? b.travellers[0]; return t ? `${t.first_name} ${t.surname}` : '' }
  return (
    <div className="max-w-4xl grid gap-6">
      <h1 className="text-xl font-semibold">Reassign bookings</h1>
      <p className="text-muted">Move bookings from one person to another, for example when someone leaves the team. Each booking keeps the previous person in its history.</p>
      <form method="get" className="card p-4 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] items-end">
        <div><label className="label" htmlFor="r_field">Reassign</label>
          <select id="r_field" name="field" defaultValue={field} className="input">{Object.entries(REASSIGN_FIELDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div><label className="label" htmlFor="r_from">From</label>
          <select id="r_from" name="from" defaultValue={from} required className="input">
            <option value="" disabled>Choose a person</option>
            <option value="none">Nobody (no Ops owner yet)</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.display_name}{u.active ? '' : ' (switched off)'}</option>)}
          </select></div>
        <div><label className="label" htmlFor="r_scope">Which bookings</label>
          <select id="r_scope" name="scope" defaultValue={scope} className="input">{Object.entries(REASSIGN_SCOPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <button className="btn">Show bookings</button>
      </form>
      {from && (
        rows.length === 0
          ? <p className="text-muted">{name(from === 'none' ? null : from)} has no bookings that match.</p>
          : (
            <form action={bulkReassign} className="card overflow-x-auto">
              <input type="hidden" name="field" value={field} /><input type="hidden" name="from" value={from} /><input type="hidden" name="scope" value={scope} />
              <div className="flex flex-wrap items-end gap-3 p-4">
                <div><label className="label" htmlFor="r_to">Move the ticked {rows.length === 1 ? 'booking' : `bookings (${rows.length})`} to</label>
                  <select id="r_to" name="to" required defaultValue="" className="input"><option value="" disabled>Choose a person</option>{targets.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}</select></div>
                <button className="btn btn-primary">Reassign</button>
                <span className="hint">Untick any booking that should stay with {from === 'none' ? 'nobody' : name(from)}.</span>
              </div>
              <table className="w-full">
                <thead><tr><th className="th w-10"><span className="sr-only">Move</span></th><th className="th">Trip code</th><th className="th">Lead traveller</th><th className="th">Starts</th><th className="th">Status</th></tr></thead>
                <tbody>{rows.map((b) => (
                  <tr key={b.id}>
                    <td className="td"><input type="checkbox" name="booking" value={b.id} defaultChecked aria-label={`Move ${b.trip_code ?? 'booking'}`} /></td>
                    <td className="td"><a href={`/bookings/${b.id}`} className="underline text-accent">{b.trip_code ?? 'No trip code'}</a></td>
                    <td className="td">{lead(b)}</td>
                    <td className="td whitespace-nowrap">{fmtDate(b.trip_start_date)}</td>
                    <td className="td">{STATUS_LABEL[b.status] ?? b.status}</td>
                  </tr>
                ))}</tbody>
              </table>
            </form>
          )
      )}
    </div>
  )
}
