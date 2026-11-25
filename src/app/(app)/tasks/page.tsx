import Link from 'next/link'
import { DestinationBar, DestinationComingSoon } from '@/components/DestinationBar'
import { FilterGrid, FilterSelect, ListToolbar, NewButton } from '@/components/ListToolbar'
import { requireDestination } from '@/lib/destination'
import { fetchRefs } from '@/lib/data'
import { fmtDate } from '@/lib/format'
import { effectiveStatus, manilaToday, PRIORITY_LABEL, sortTasks, STATUS_CODE, type TaskStatus } from '@/lib/issues'
import { requirePerm } from '@/lib/session'
import { Modal, ModalCancel } from '@/components/Modal'
import { IconLink, IconSubmit } from '@/components/IconActions'
import { createTask, deleteTask, setTaskStatus, updateTask } from './actions'

type Task = { id: string; priority: number; assigned_by: string; assigned_to: string; task: string; due_date: string; status: TaskStatus; notes: string | null }
const chipFor = (s: string) => (s === 'done' ? 'chip-ok' : s === 'od' ? 'chip-bad' : '')

export default async function Tasks({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; who?: string; show?: string; new?: string; q?: string; edit?: string }> }) {
  const { error, saved, who = 'mine', show = 'active', new: isNew, q = '', edit } = await searchParams
  const { sb, me, perms } = await requirePerm('bookings.read')
  const canWrite = perms.has('bookings.write')
  const dest = await requireDestination('/tasks')
  if (dest !== 'camino') return <div className="grid gap-4"><h1 className="text-xl font-semibold">Tasks</h1><DestinationBar path="/tasks" dest={dest} /><DestinationComingSoon dest={dest} what="Tasks" /></div>
  const { users } = await fetchRefs(sb)
  const staff = users.filter((u) => u.active && u.role)
  const name = (id: string) => users.find((u) => u.id === id)?.display_name ?? 'Unknown'
  const { data } = await sb.from('tasks').select('id,priority,assigned_by,assigned_to,task,due_date,status,notes').eq('destination', dest).limit(1000)
  const today = manilaToday()
  const all = (data ?? []) as Task[]
  const openMine = all.filter((t) => t.assigned_to === me.id && t.status !== 'done').length
  const openAll = all.filter((t) => t.status !== 'done').length
  let rows = all
  if (who === 'mine') rows = rows.filter((t) => t.assigned_to === me.id)
  else if (who === 'byme') rows = rows.filter((t) => t.assigned_by === me.id)
  else if (who !== 'all') rows = rows.filter((t) => t.assigned_to === who)
  if (show === 'active') rows = rows.filter((t) => t.status !== 'done')
  const needle = q.trim().toLowerCase()
  if (needle) rows = rows.filter((t) => `${t.task} ${t.notes ?? ''} ${name(t.assigned_to)} ${name(t.assigned_by)}`.toLowerCase().includes(needle))
  const filterCount = (who !== 'mine' ? 1 : 0) + (show !== 'active' ? 1 : 0)
  rows = sortTasks(rows, today)

  return (
    <div className="grid gap-4">
      <ListToolbar title="Tasks" action="/tasks" q={q} searchLabel="Search tasks" placeholder="Search task, notes or person" activeFilters={filterCount}
        newButton={canWrite ? <NewButton href="/tasks?new=1" label="New task" /> : undefined}>
        <FilterGrid>
          <FilterSelect name="who" label="Show tasks" value={who} blank={null}
            options={[['mine', 'Assigned to me'], ['byme', 'Assigned by me'], ['all', 'Everyone'], ...staff.filter((u) => u.id !== me.id).map((u) => [u.id, `Assigned to ${u.display_name}`] as [string, string])]} />
          <FilterSelect name="show" label="Completed tasks" value={show} blank={null} options={[['active', 'Hide completed'], ['all', 'Show completed too']]} />
          <div className="flex gap-2"><button className="btn btn-primary">Apply</button><Link href="/tasks" className="btn">Clear</Link></div>
        </FilterGrid>
      </ListToolbar>
      <DestinationBar path="/tasks" dest={dest} />
      <nav aria-label="Task view" className="grid grid-cols-2 gap-3">
        {([['mine', 'Assigned to me', openMine], ['all', 'All tasks', openAll]] as const).map(([k, label, n]) => {
          const on = who === k
          const qs = new URLSearchParams({ who: k, ...(show !== 'active' ? { show } : {}), ...(q ? { q } : {}) }).toString()
          return (
            <Link key={k} href={`/tasks?${qs}`} aria-current={on ? 'page' : undefined}
              className={`card p-4 flex items-center justify-between gap-3 transition ${on ? '!border-[var(--accent)] ring-2 ring-[var(--accent)] card-strong' : 'hover:border-[var(--accent)]'}`}>
              <span className="font-medium">{label}</span>
              <span className="text-2xl font-semibold tabular-nums">{n}<span className="ml-1 text-xs font-normal text-muted">open</span></span>
            </Link>
          )
        })}
      </nav>
      {error && <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{error}</p>}
      {saved && <p role="status" className="chip chip-ok !rounded-md !px-3 !py-2 !text-sm">{saved}</p>}
      {canWrite && isNew && (
        <Modal title="New task" closeHref="/tasks">
          <form action={createTask} className="modal-form">
            <div><label className="label" htmlFor="priority">Priority</label>
              <select id="priority" name="priority" defaultValue="3" className="input">{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} · {PRIORITY_LABEL[n]}</option>)}</select></div>
            <div><label className="label" htmlFor="assigned_to">Assigned to</label>
              <select id="assigned_to" name="assigned_to" required defaultValue={me.id} className="input">{staff.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}</select></div>
            <div><label className="label" htmlFor="due_date">Due date</label><input id="due_date" name="due_date" type="date" required className="input" /></div>
            <div className="full"><label className="label" htmlFor="task">Task</label><textarea id="task" name="task" rows={2} required maxLength={2000} className="input" /></div>
            <div className="full"><label className="label" htmlFor="notes">Notes</label><textarea id="notes" name="notes" rows={2} maxLength={4000} className="input" /></div>
            <div className="modal-actions"><span className="hint">Assigned by you ({me.display_name}).</span><ModalCancel /><button className="btn btn-primary">Assign task</button></div>
          </form>
        </Modal>
      )}
      {canWrite && edit && (() => {
        const t = all.find((x) => x.id === edit)
        if (!t) return null
        return (
          <Modal title="Edit task" closeHref="/tasks">
            <form action={updateTask.bind(null, t.id)} className="modal-form">
              <div><label className="label" htmlFor="e_priority">Priority</label><select id="e_priority" name="priority" defaultValue={t.priority} className="input">{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} · {PRIORITY_LABEL[n]}</option>)}</select></div>
              <div><label className="label" htmlFor="e_assigned">Assigned to</label><select id="e_assigned" name="assigned_to" defaultValue={t.assigned_to} className="input">{staff.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}</select></div>
              <div><label className="label" htmlFor="e_due">Due date</label><input id="e_due" name="due_date" type="date" defaultValue={t.due_date} className="input" required /></div>
              <div><label className="label" htmlFor="e_status">Status</label><select id="e_status" name="status" defaultValue={t.status === 'done' ? 'done' : 'og'} className="input"><option value="og">{STATUS_CODE.og}</option><option value="done">{STATUS_CODE.done}</option></select></div>
              <div className="full"><label className="label" htmlFor="e_task">Task</label><textarea id="e_task" name="task" defaultValue={t.task} rows={3} className="input" required /></div>
              <div className="full"><label className="label" htmlFor="e_notes">Notes</label><textarea id="e_notes" name="notes" defaultValue={t.notes ?? ''} rows={3} className="input" /></div>
              <div className="modal-actions"><ModalCancel /><button className="btn btn-primary">Save changes</button></div>
            </form>
          </Modal>
        )
      })()}
      <p className="text-xs text-muted">Priority: {[1, 2, 3, 4].map((n) => `${n} ${PRIORITY_LABEL[n]}`).join(' · ')}. Overdue appears by itself when a task is past its due date and not Completed.</p>

      <div className="card overflow-x-auto">
        <table className="stack-table w-full text-sm">
          <thead><tr><th className="th">Pri</th><th className="th">Task</th><th className="th">Assigned by</th><th className="th">Assigned to</th><th className="th">Due</th><th className="th">Status</th>{canWrite && <th className="th text-right">Actions</th>}</tr></thead>
          <tbody>
            {rows.map((t) => {
              const st = effectiveStatus(t, today)
              return (
                <tr key={t.id} className="row-hover">
                  <td className="td" title={PRIORITY_LABEL[t.priority]}><span className="chip">{t.priority}</span></td>
                  <td className="td stack-full min-w-64">
                    <p className="whitespace-pre-wrap break-words">{t.task}</p>
                    {t.notes && <p className="text-xs text-muted mt-1 whitespace-pre-wrap break-words">{t.notes}</p>}
                  </td>
                  <td className="td whitespace-nowrap">{name(t.assigned_by)}</td>
                  <td className="td whitespace-nowrap">{name(t.assigned_to)}</td>
                  <td className="td whitespace-nowrap">{fmtDate(t.due_date)}</td>
                  <td className="td whitespace-nowrap">
                    <span className={`chip ${chipFor(st)}`}>{st === 'od' ? 'Overdue' : st === 'done' ? 'Completed' : 'Ongoing'}</span>
                  </td>
                  {canWrite && (
                    <td className="td whitespace-nowrap text-right">
                      <span className="inline-flex gap-1">
                        {t.status === 'done'
                          ? <form action={setTaskStatus.bind(null, t.id, 'og')}><IconSubmit label="Reopen task" icon="reopen" /></form>
                          : <form action={setTaskStatus.bind(null, t.id, 'done')}><IconSubmit label="Mark completed" icon="resolve" tone="ok" /></form>}
                        <IconLink href={`/tasks?${new URLSearchParams({ who, ...(show !== 'active' ? { show } : {}), ...(q ? { q } : {}), edit: t.id })}#edit`} label="Edit task" icon="edit" />
                        <form action={deleteTask.bind(null, t.id)}><IconSubmit label="Delete task" icon="delete" tone="bad" confirm="Delete this task? This cannot be undone." /></form>
                      </span>
                    </td>
                  )}
                </tr>
              )
            })}
            {!rows.length && <tr><td className="td text-muted" colSpan={canWrite ? 7 : 6}>No tasks to show.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
