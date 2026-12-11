import type { SupabaseClient } from '@supabase/supabase-js'
import { ArrowDown, ArrowUp } from 'lucide-react'
import Link from 'next/link'
import { IconLink } from '@/components/IconActions'
import { FilterDateRange, FilterGrid, FilterSelect, ListToolbar, NewButton } from '@/components/ListToolbar'
import { Modal, ModalCancel } from '@/components/Modal'
import { orLike, pageNumber, readFilters, UUID } from '@/lib/cs'
import { fmtDate } from '@/lib/format'
import { PRIORITY_LABEL } from '@/lib/issues'
import { saveTriage, setTriageOpen } from './actions'
import type { Options } from './page'
import { asOptions, Combo, csHref, Empty, LoadError, merge, Pager, Pills, SIZE, type Sp } from './parts'

const COLS = 'id,raised_on,reference,priority,issue,route,assigned_by,assigned_to,resolution,open,resolved_on,resolved_by'
const PRIORITIES = Object.entries(PRIORITY_LABEL).map(([k, l]) => [k, `${k}: ${l}`] as const)
type Row = { id: string; raised_on: string | null; reference: string; priority: number | null; issue: string; route: string | null; assigned_by: string | null; assigned_to: string | null; resolution: string | null; open: boolean; resolved_on: string | null; resolved_by: string | null }

export async function TriageTab({ sb, sp, options, users, today, me, openCount }: { sb: SupabaseClient; sp: Sp; options: Options; users: string[]; today: string; me: string; openCount?: number }) {
  const f = readFilters(sp, { q: 'text', state: ['open', 'resolved'], priority: Object.keys(PRIORITY_LABEL), route: 'text', assigned_to: 'text', assigned_by: 'text', from: 'day', to: 'day', sort: ['oldest'] })
  const oldest = f.sort === 'oldest', filtered = Object.keys(f).some((k) => k !== 'sort')
  const query = (head: boolean) => {
    let q = sb.from('cs_triage').select(COLS, head ? { count: 'exact', head } : undefined)
    if (f.q) q = q.or(orLike(['reference', 'issue', 'resolution'], f.q))
    if (f.state) q = q.eq('open', f.state === 'open')
    if (f.from) q = q.gte('raised_on', f.from)
    if (f.to) q = q.lte('raised_on', f.to)
    for (const k of ['priority', 'route', 'assigned_to', 'assigned_by']) if (f[k]) q = q.eq(k, f[k])
    return q
  }
  const [countRes, editRes] = await Promise.all([query(true), sp.edit && UUID.test(sp.edit) ? sb.from('cs_triage').select(COLS).eq('id', sp.edit).maybeSingle() : null])
  const total = countRes.error ? null : countRes.count
  const page = pageNumber(sp.page, total ?? 0, SIZE)
  const listRes = total ? await query(false).order('raised_on', { ascending: oldest, nullsFirst: false }).order('id').range((page - 1) * SIZE, page * SIZE - 1) : null
  const rows = (listRes?.data ?? []) as Row[]
  const failed = total === null || !!listRes?.error
  const editing = editRes?.data as Row | null | undefined
  const clear = csHref({ tab: 'triage', sort: f.sort })
  const href = (p: Sp) => csHref({ tab: 'triage', ...f, page: page > 1 ? String(page) : undefined, ...p })
  const flip = csHref({ tab: 'triage', ...f, sort: oldest ? undefined : 'oldest' }), Arrow = oldest ? ArrowUp : ArrowDown
  const form = (r?: Row) => (
    <form action={saveTriage} className="modal-form">
      <input type="hidden" name="id" value={r?.id ?? ''} />
      <div><label className="label" htmlFor="reference">Reference</label><input id="reference" name="reference" required maxLength={100} defaultValue={r?.reference} className="input" /></div>
      <div><label className="label" htmlFor="raised_on">Date raised</label><input id="raised_on" name="raised_on" type="date" required defaultValue={r?.raised_on ?? today} className="input" /></div>
      <div className="full"><label className="label" htmlFor="issue">Issue</label><textarea id="issue" name="issue" rows={4} required maxLength={5000} defaultValue={r?.issue} className="input" /></div>
      <div><label className="label" htmlFor="priority">Priority</label><select id="priority" name="priority" defaultValue={r?.priority ?? ''} className="input"><option value="">Not set</option>{PRIORITIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      <Combo name="route" label="Route" value={r?.route} options={merge(options.triage_route, options.log_route)} />
      <Combo name="assigned_to" label="Assigned to" value={r?.assigned_to} options={merge(users, options.triage_to)} />
      <Combo name="assigned_by" label="Assigned by" value={r ? r.assigned_by : me} options={merge(users, options.triage_by)} />
      <div className="full"><label className="label" htmlFor="resolution">Notes</label><textarea id="resolution" name="resolution" rows={2} maxLength={5000} defaultValue={r?.resolution ?? ''} className="input" /></div>
      <div className="modal-actions"><ModalCancel /><button className="btn btn-primary">{r ? 'Save' : 'Add issue'}</button></div>
    </form>
  )

  return (
    <>
      <Pills label="State" items={([['All', undefined], ['Open', 'open'], ['Resolved', 'resolved']] as const).map(([text, v]) => ({ text, href: csHref({ tab: 'triage', ...f, state: v }), on: f.state === v, n: v === 'open' ? openCount : undefined }))} />
      <ListToolbar action="/cs" hidden={{ tab: 'triage', state: f.state, sort: f.sort }} q={f.q} searchLabel="Search reference or issue" placeholder="Search reference or issue" activeFilters={Object.keys(f).filter((k) => !['q', 'state', 'sort'].includes(k)).length}
        newButton={<NewButton href={href({ add: '1' })} label="Add issue" />}>
        <FilterGrid>
          <FilterSelect name="priority" label="Priority" value={f.priority} options={PRIORITIES} />
          <FilterSelect name="route" label="Route" value={f.route} options={asOptions(options.triage_route ?? [])} />
          <FilterSelect name="assigned_to" label="Assigned to" value={f.assigned_to} options={asOptions(options.triage_to ?? [])} />
          <FilterSelect name="assigned_by" label="Assigned by" value={f.assigned_by} options={asOptions(options.triage_by ?? [])} />
          <FilterDateRange label="Date raised" from={f.from} to={f.to} className="col-span-2" />
          <div className="flex gap-2"><button className="btn btn-primary">Apply</button><Link href={clear} className="btn">Clear</Link></div>
        </FilterGrid>
      </ListToolbar>
      {sp.add ? <Modal title="Add issue" closeHref={href({})}>{form()}</Modal>
      : sp.edit && <Modal title="Edit issue" closeHref={href({})}>{editRes?.error ? <p role="alert">Could not load this. Close it and try again.</p> : editing ? form(editing) : <p>This is no longer here.</p>}</Modal>}
      {failed ? <LoadError what="the issues" /> : (
        <>
        <Link href={flip} scroll={false} className="btn w-fit md:hidden">{oldest ? 'Oldest first' : 'Newest first'}<Arrow size={16} aria-hidden /></Link>
        <div className="card overflow-x-auto">
          <table className="stack-table w-full text-sm">
            <thead><tr><th className="th" aria-sort={oldest ? 'ascending' : 'descending'}><Link href={flip} scroll={false} title={oldest ? 'Show newest first' : 'Show oldest first'} className="inline-flex items-center gap-1 hover:underline">Raised<Arrow size={14} aria-hidden /></Link></th><th className="th">Reference</th><th className="th">Priority</th><th className="th">Issue</th><th className="th">Route</th><th className="th">Assigned to</th><th className="th">Status</th><th className="th">Notes</th><th className="th text-right">Actions</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="row-hover">
                  <td className="td whitespace-nowrap">{fmtDate(r.raised_on)}</td>
                  <td className="td break-words">{r.reference}</td>
                  <td className="td">{r.priority ? <span className={`chip whitespace-nowrap ${r.open && r.priority === 1 ? 'chip-bad' : ''}`} title={PRIORITY_LABEL[r.priority]}>Priority {r.priority}</span> : <span className="text-muted">Not set</span>}</td>
                  <td className="td stack-full min-w-60"><p className="line-clamp-3 max-w-prose whitespace-pre-wrap break-words">{r.issue}</p></td>
                  <td className="td">{r.route}</td>
                  <td className="td">{r.assigned_to}{r.assigned_by && <><br /><span className="text-xs text-muted">from {r.assigned_by}</span></>}</td>
                  <td className="td"><span className={`chip ${r.open ? 'chip-warn' : 'chip-ok'}`}>{r.open ? 'Open' : 'Resolved'}</span>{r.resolved_on && <p className="mt-1 text-xs text-muted">{fmtDate(r.resolved_on)} by {r.resolved_by}</p>}</td>
                  <td className="td stack-full"><p className="line-clamp-3 min-w-40 whitespace-pre-wrap break-words">{r.resolution}</p></td>
                  <td className="td stack-full"><div className="flex flex-wrap items-center justify-end gap-1 md:flex-nowrap">
                    <form action={setTriageOpen}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="open" value={r.open ? '0' : '1'} /><button className="btn whitespace-nowrap" aria-label={r.open ? `Mark ${r.reference} resolved` : `Reopen ${r.reference}`}>{r.open ? 'Mark resolved' : 'Reopen'}</button></form>
                    <IconLink href={href({ edit: r.id })} label={`Edit ${r.reference}`} icon="edit" />
                  </div></td>
                </tr>
              ))}
              {!rows.length && <Empty cols={9} text="No issues yet." clear={filtered ? clear : undefined} />}
            </tbody>
          </table>
        </div>
        </>
      )}
      {!failed && <Pager page={page} total={total ?? 0} what="issue" href={(p) => href({ page: p })} />}
    </>
  )
}
