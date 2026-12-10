import type { SupabaseClient } from '@supabase/supabase-js'
import Link from 'next/link'
import { IconLink } from '@/components/IconActions'
import { FilterDateRange, FilterGrid, FilterSelect, ListToolbar, NewButton } from '@/components/ListToolbar'
import { Modal, ModalCancel } from '@/components/Modal'
import { orLike, pageNumber, readFilters, UUID, WORK_STATUS } from '@/lib/cs'
import { fmtDateTime } from '@/lib/format'
import { saveWork } from './actions'
import type { Options } from './page'
import { asOptions, Combo, csHref, Empty, LoadError, merge, Pager, Pills, SIZE, type Sp } from './parts'

const COLS = 'id,logged_at,person,task,type,status,notes'
const CHIP = { done: 'chip-ok', in_progress: 'chip-accent', not_started: 'chip-warn' } as const
type Row = { id: string; logged_at: string; person: string; task: string; type: string | null; status: keyof typeof WORK_STATUS; notes: string | null }

export async function WorkTab({ sb, sp, options, users, me }: { sb: SupabaseClient; sp: Sp; options: Options; users: string[]; me: string }) {
  const f = readFilters(sp, { q: 'text', person: 'text', status: Object.keys(WORK_STATUS), type: 'text', from: 'day', to: 'day' })
  const query = (head: boolean) => {
    let q = sb.from('cs_work').select(COLS, head ? { count: 'exact', head } : undefined)
    if (f.q) q = q.or(orLike(['task', 'notes'], f.q))
    for (const k of ['person', 'status', 'type']) if (f[k]) q = q.eq(k, f[k])
    if (f.from) q = q.gte('logged_at', `${f.from}T00:00:00+08:00`) // Manila days
    if (f.to) q = q.lte('logged_at', `${f.to}T23:59:59.999999+08:00`)
    return q
  }
  const [countRes, editRes] = await Promise.all([query(true), sp.edit && UUID.test(sp.edit) ? sb.from('cs_work').select(COLS).eq('id', sp.edit).maybeSingle() : null])
  const total = countRes.error ? null : countRes.count
  const page = pageNumber(sp.page, total ?? 0, SIZE)
  const listRes = total ? await query(false).order('open', { ascending: false }).order('logged_at', { ascending: false }).order('id').range((page - 1) * SIZE, page * SIZE - 1) : null
  const rows = (listRes?.data ?? []) as Row[]
  const failed = total === null || !!listRes?.error
  const editing = editRes?.data as Row | null | undefined
  const clear = csHref({ tab: 'work' })
  const href = (p: Sp) => csHref({ tab: 'work', ...f, page: page > 1 ? String(page) : undefined, ...p })
  const people = options.work_person ?? []
  const form = (r?: Row) => (
    <form action={saveWork} className="modal-form">
      <input type="hidden" name="id" value={r?.id ?? ''} />
      <div className="full"><label className="label" htmlFor="task">Task</label><textarea id="task" name="task" rows={2} required maxLength={2000} defaultValue={r?.task} className="input" /></div>
      <div><label className="label" htmlFor="status">Status</label><select id="status" name="status" defaultValue={r?.status ?? 'done'} className="input">{Object.entries(WORK_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      <Combo name="person" label="Person" value={r?.person ?? me} options={merge(users, people.map(([p]) => p))} required />
      <div className="full"><label className="label" htmlFor="notes">Notes</label><textarea id="notes" name="notes" rows={2} maxLength={5000} defaultValue={r?.notes ?? ''} className="input" /></div>
      <div className="modal-actions"><ModalCancel /><button className="btn btn-primary">{r ? 'Save' : 'Add task'}</button></div>
    </form>
  )

  return (
    <>
      {people.length > 0 && <Pills label="Person" items={[{ text: 'Everyone', href: csHref({ tab: 'work', ...f, person: undefined }), on: !f.person, n: people.reduce((n, p) => n + p[1], 0) }, ...people.map(([p, n]) => ({ text: p, href: csHref({ tab: 'work', ...f, person: p }), on: f.person === p, n }))]} />}
      <ListToolbar action="/cs" hidden={{ tab: 'work', person: f.person }} q={f.q} searchLabel="Search tasks or notes" placeholder="Search tasks or notes" activeFilters={['status', 'type', 'from', 'to'].filter((k) => f[k]).length}
        newButton={<NewButton href={href({ add: '1' })} label="Add task" />}>
        <FilterGrid>
          <FilterSelect name="status" label="Status" value={f.status} options={Object.entries(WORK_STATUS)} />
          <FilterSelect name="type" label="Type" value={f.type} options={asOptions(options.work_type ?? [])} />
          <FilterDateRange label="Logged (Manila date)" from={f.from} to={f.to} className="col-span-2" />
          <div className="flex gap-2"><button className="btn btn-primary">Apply</button><Link href={clear} className="btn">Clear</Link></div>
        </FilterGrid>
      </ListToolbar>
      {sp.add ? <Modal title="Add task" closeHref={href({})}>{form()}</Modal>
      : sp.edit && <Modal title="Edit task" closeHref={href({})}>{editRes?.error ? <p role="alert">Could not load this. Close it and try again.</p> : editing ? form(editing) : <p>This is no longer here.</p>}</Modal>}
      {failed ? <LoadError what="the tasks" /> : (
        <div className="card overflow-x-auto">
          <table className="stack-table w-full text-sm">
            <thead><tr><th className="th">Logged</th><th className="th">Task</th><th className="th">Type</th><th className="th">Status</th><th className="th">By</th><th className="th">Notes</th><th className="th text-right">Actions</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="row-hover">
                  <td className="td whitespace-nowrap">{fmtDateTime(r.logged_at, 'manila')}</td>
                  <td className="td stack-full min-w-60"><p className="line-clamp-3 break-words">{r.task}</p></td>
                  <td className="td">{r.type}</td>
                  <td className="td"><span className={`chip whitespace-nowrap ${CHIP[r.status]}`}>{WORK_STATUS[r.status]}</span></td>
                  <td className="td">{r.person}</td>
                  <td className="td stack-full"><p className="line-clamp-2 max-w-80 break-words">{r.notes}</p></td>
                  <td className="td stack-full"><div className="flex justify-end"><IconLink href={href({ edit: r.id })} label={`Edit ${r.task.slice(0, 60)}`} icon="edit" /></div></td>
                </tr>
              ))}
              {!rows.length && <Empty cols={7} text="No tasks yet." clear={Object.keys(f).length ? clear : undefined} />}
            </tbody>
          </table>
        </div>
      )}
      {!failed && <Pager page={page} total={total ?? 0} what="task" href={(p) => href({ page: p })} />}
    </>
  )
}
