import type { SupabaseClient } from '@supabase/supabase-js'
import Link from 'next/link'
import { IconLink } from '@/components/IconActions'
import { FilterDateRange, FilterGrid, FilterSelect, ListToolbar, NewButton } from '@/components/ListToolbar'
import { Modal, ModalCancel } from '@/components/Modal'
import { orLike, pageNumber, readFilters, UUID } from '@/lib/cs'
import { fmtDate } from '@/lib/format'
import { saveLog } from './actions'
import type { Options } from './page'
import { asOptions, Combo, csHref, Empty, LoadError, merge, Pager, SIZE, type Sp } from './parts'

const COLS = 'id,sent_on,reference,person,route,type,response'
type Row = { id: string; sent_on: string; reference: string; person: string | null; route: string | null; type: string | null; response: string | null }

export async function LogTab({ sb, sp, options, users, today, me }: { sb: SupabaseClient; sp: Sp; options: Options; users: string[]; today: string; me: string }) {
  const f = readFilters(sp, { q: 'text', from: 'day', to: 'day', person: 'text', route: 'text', type: 'text', reply: ['yes', 'no'] })
  const query = (head: boolean) => {
    let q = sb.from('cs_log').select(COLS, head ? { count: 'exact', head } : undefined)
    if (f.q) q = q.or(orLike(['reference', 'response', 'type'], f.q))
    if (f.from) q = q.gte('sent_on', f.from)
    if (f.to) q = q.lte('sent_on', f.to)
    for (const k of ['person', 'route', 'type']) if (f[k]) q = q.eq(k, f[k])
    if (f.reply) q = f.reply === 'yes' ? q.not('response', 'is', null) : q.is('response', null)
    return q
  }
  const [countRes, editRes] = await Promise.all([query(true), sp.edit && UUID.test(sp.edit) ? sb.from('cs_log').select(COLS).eq('id', sp.edit).maybeSingle() : null])
  const total = countRes.error ? null : countRes.count
  const page = pageNumber(sp.page, total ?? 0, SIZE)
  const listRes = total ? await query(false).order('sent_on', { ascending: false }).order('id').range((page - 1) * SIZE, page * SIZE - 1) : null
  const rows = (listRes?.data ?? []) as Row[]
  const failed = total === null || !!listRes?.error
  const editing = editRes?.data as Row | null | undefined
  const clear = csHref({ tab: 'log' })
  const href = (p: Sp) => csHref({ tab: 'log', ...f, page: page > 1 ? String(page) : undefined, ...p })
  const form = (r?: Row) => (
    <form action={saveLog} className="modal-form">
      <input type="hidden" name="id" value={r?.id ?? ''} />
      <div className="full">
        {r ? <><label className="label" htmlFor="reference">Reference</label><input id="reference" name="reference" required maxLength={300} defaultValue={r.reference} className="input" /></>
        : <><label className="label" htmlFor="reference">References, one per line</label><textarea id="reference" name="reference" rows={3} required className="input" /></>}
      </div>
      <div><label className="label" htmlFor="sent_on">Date sent</label><input id="sent_on" name="sent_on" type="date" required defaultValue={r?.sent_on ?? today} className="input" /></div>
      <Combo name="type" label="Type" value={r?.type} options={merge(options.log_type)} required={!r} />
      <Combo name="route" label="Route" value={r?.route} options={merge(options.log_route)} />
      <Combo name="person" label="Sent by" value={r ? r.person : me} options={merge(users, options.log_person)} />
      <div className="full"><label className="label" htmlFor="response">Client’s reply</label><textarea id="response" name="response" rows={3} maxLength={5000} defaultValue={r?.response ?? ''} className="input" /></div>
      <div className="modal-actions"><ModalCancel /><button className="btn btn-primary">{r ? 'Save' : 'Add to log'}</button></div>
    </form>
  )

  return (
    <>
      <ListToolbar action="/cs" hidden={{ tab: 'log' }} q={f.q} searchLabel="Search reference, type or reply" placeholder="Search reference, type or reply" activeFilters={Object.keys(f).filter((k) => k !== 'q').length}
        newButton={<NewButton href={href({ add: '1' })} label="Add to log" />}>
        <FilterGrid>
          <FilterSelect name="person" label="Person" value={f.person} options={asOptions(options.log_person ?? [])} />
          <FilterSelect name="route" label="Route" value={f.route} options={asOptions(options.log_route ?? [])} />
          <FilterSelect name="type" label="Type" value={f.type} options={asOptions(options.log_type ?? [])} />
          <FilterSelect name="reply" label="Reply" value={f.reply} options={[['yes', 'Replied'], ['no', 'No reply']]} />
          <FilterDateRange label="Date sent" from={f.from} to={f.to} className="col-span-2" />
          <div className="flex gap-2"><button className="btn btn-primary">Apply</button><Link href={clear} className="btn">Clear</Link></div>
        </FilterGrid>
      </ListToolbar>
      {sp.add ? <Modal title="Add to log" closeHref={href({})}>{form()}</Modal>
      : sp.edit && <Modal title="Edit log entry" closeHref={href({})}>{editRes?.error ? <p role="alert">Could not load this. Close it and try again.</p> : editing ? form(editing) : <p>This is no longer here.</p>}</Modal>}
      {failed ? <LoadError what="the log" /> : (
        <div className="card overflow-x-auto">
          <table className="stack-table w-full text-sm">
            <thead><tr><th className="th">Date</th><th className="th">Reference</th><th className="th">Type</th><th className="th">Route</th><th className="th">By</th><th className="th">Reply</th><th className="th text-right">Actions</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="row-hover">
                  <td className="td whitespace-nowrap">{fmtDate(r.sent_on)}</td>
                  <td className="td stack-full break-words">{r.reference}</td>
                  <td className="td break-words">{r.type}</td><td className="td">{r.route}</td><td className="td whitespace-nowrap">{r.person}</td>
                  <td className="td stack-full min-w-48">{r.response ? <p className="line-clamp-2 break-words">{r.response}</p> : <span className="text-muted">No reply</span>}</td>
                  <td className="td stack-full"><div className="flex justify-end"><IconLink href={href({ edit: r.id })} label={`Edit ${r.reference}`} icon="edit" /></div></td>
                </tr>
              ))}
              {!rows.length && <Empty cols={7} text="Nothing logged yet." clear={Object.keys(f).length ? clear : undefined} />}
            </tbody>
          </table>
        </div>
      )}
      {!failed && <Pager page={page} total={total ?? 0} what="notification" href={(p) => href({ page: p })} />}
    </>
  )
}
