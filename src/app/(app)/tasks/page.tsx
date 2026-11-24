import { Plus } from 'lucide-react'
import Link from 'next/link'
import { DestinationBar, DestinationComingSoon } from '@/components/DestinationBar'
import { getDestination } from '@/lib/destination'
import { fetchRefs } from '@/lib/data'
import { fmtDate } from '@/lib/format'
import { effectiveStatus, manilaToday, PRIORITY_LABEL, sortTasks, STATUS_CODE, type TaskStatus } from '@/lib/issues'
import { requirePerm } from '@/lib/session'
import { createTask, deleteTask, setTaskStatus, updateTask } from './actions'

type Task = { id: string; priority: number; assigned_by: string; assigned_to: string; task: string; due_date: string; status: TaskStatus; notes: string | null }
const chipFor = (s: string) => (s === 'done' ? 'chip-ok' : s === 'od' ? 'chip-bad' : s === 'problem' ? 'chip-warn' : '')

export default async function Tasks({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; who?: string; show?: string; new?: string }> }) {
  const { error, saved, who = 'mine', show = 'active', new: isNew } = await searchParams
  const { sb, me, perms } = await requirePerm('bookings.read')
  const canWrite = perms.has('bookings.write')
  const dest = await getDestination()
  if (dest !== 'camino') return <div className="grid gap-4 max-w-6xl"><h1 className="text-xl font-semibold">Tasks</h1><DestinationBar path="/tasks" dest={dest} /><DestinationComingSoon dest={dest} what="Tasks" /></div>
  const { users } = await fetchRefs(sb)
  const staff = users.filter((u) => u.active && u.role)
  const name = (id: string) => users.find((u) => u.id === id)?.display_name ?? 'Unknown'
  const { data } = await sb.from('tasks').select('id,priority,assigned_by,assigned_to,task,due_date,status,notes').eq('destination', dest).limit(1000)
  const today = manilaToday()
  let rows = (data ?? []) as Task[]
  if (who === 'mine') rows = rows.filter((t) => t.assigned_to === me.id)
  else if (who === 'byme') rows = rows.filter((t) => t.assigned_by === me.id)
  else if (who !== 'all') rows = rows.filter((t) => t.assigned_to === who)
  if (show === 'active') rows = rows.filter((t) => t.status !== 'done')
  rows = sortTasks(rows, today)
  const f = (w: string, label: string) => <Link href={`/tasks?who=${w}&show=${show}`} className={`chip ${who === w ? 'chip-warn' : ''}`}>{label}</Link>

  return (
    <div className="max-w-6xl grid gap-4">
      <div className="flex items-baseline justify-between gap-4 flex-wrap">
        <h1 className="text-xl font-semibold">Tasks</h1>
        <div className="flex items-center gap-4">
          <p className="text-muted">{rows.length} shown</p>
          {canWrite && <Link href="/tasks?new=1" className="btn btn-primary"><Plus size={16} aria-hidden />New task</Link>}
        </div>
      </div>
      <DestinationBar path="/tasks" dest={dest} />
      {error && <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm">{error}</p>}
      {saved && <p role="status" className="chip chip-ok !rounded-md !px-3 !py-2 !text-sm">{saved}</p>}
      {canWrite && isNew && (
        <section id="new" aria-label="New task" className="card card-strong p-4"><h2 className="font-semibold">New task</h2>
          <form action={createTask} className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-3">
            <div><label className="label" htmlFor="priority">Priority</label>
              <select id="priority" name="priority" defaultValue="3" className="input">{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} · {PRIORITY_LABEL[n]}</option>)}</select></div>
            <div><label className="label" htmlFor="assigned_to">Assigned to</label>
              <select id="assigned_to" name="assigned_to" required defaultValue={me.id} className="input">{staff.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}</select></div>
            <div><label className="label" htmlFor="due_date">Due date</label><input id="due_date" name="due_date" type="date" required className="input" /></div>
            <div className="col-span-2 md:col-span-3"><label className="label" htmlFor="task">Task</label><textarea id="task" name="task" rows={2} required maxLength={2000} className="input" /></div>
            <div className="col-span-2 md:col-span-3"><label className="label" htmlFor="notes">Notes</label><textarea id="notes" name="notes" rows={2} maxLength={4000} className="input" /></div>
            <p className="text-xs text-muted col-span-2 md:col-span-2 self-center">Assigned by you ({me.display_name}).</p>
            <div className="flex gap-2"><button className="btn btn-primary">Assign</button><Link href="/tasks" className="btn">Cancel</Link></div>
          </form>
        </section>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {f('mine', 'Assigned to me')}{f('byme', 'Assigned by me')}{f('all', 'Everyone')}
        {staff.filter((u) => u.id !== me.id).map((u) => f(u.id, u.display_name))}
        <Link href={`/tasks?who=${who}&show=${show === 'active' ? 'all' : 'active'}`} className="chip ml-auto">{show === 'active' ? 'Show done too' : 'Hide done'}</Link>
      </div>
      <p className="text-xs text-muted">Priority: {[1, 2, 3, 4].map((n) => `${n} ${PRIORITY_LABEL[n]}`).join(' · ')}. OD appears by itself when a task is past its due date and not Done.</p>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr><th className="th">Pri</th><th className="th">Task</th><th className="th">Assigned by</th><th className="th">Assigned to</th><th className="th">Due</th><th className="th">Status</th></tr></thead>
          <tbody>
            {rows.map((t) => {
              const st = effectiveStatus(t, today)
              return (
                <tr key={t.id} className="row-hover">
                  <td className="td" title={PRIORITY_LABEL[t.priority]}><span className="chip">{t.priority}</span></td>
                  <td className="td min-w-64">
                    <p className="whitespace-pre-wrap break-words">{t.task}</p>
                    {t.notes && <p className="text-xs text-muted mt-1 whitespace-pre-wrap break-words">{t.notes}</p>}
                    {canWrite && (
                      <details className="mt-2"><summary className="cursor-pointer text-xs text-muted">Edit</summary>
                        <form action={updateTask.bind(null, t.id)} className="mt-2 grid grid-cols-2 gap-2">
                          <select name="priority" defaultValue={t.priority} aria-label="Priority" className="input">{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} · {PRIORITY_LABEL[n]}</option>)}</select>
                          <select name="assigned_to" defaultValue={t.assigned_to} aria-label="Assigned to" className="input">{staff.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}</select>
                          <input name="due_date" type="date" defaultValue={t.due_date} aria-label="Due date" className="input" required />
                          <select name="status" defaultValue={t.status} aria-label="Status" className="input"><option value="og">{STATUS_CODE.og}</option><option value="problem">{STATUS_CODE.problem}</option><option value="done">{STATUS_CODE.done}</option></select>
                          <textarea name="task" defaultValue={t.task} rows={2} aria-label="Task" className="input col-span-2" required />
                          <textarea name="notes" defaultValue={t.notes ?? ''} rows={2} aria-label="Notes" className="input col-span-2" />
                          <button className="btn btn-primary">Save</button>
                        </form>
                        <form action={deleteTask.bind(null, t.id)} className="mt-2"><button className="btn btn-danger">Delete</button></form>
                      </details>
                    )}
                  </td>
                  <td className="td whitespace-nowrap">{name(t.assigned_by)}</td>
                  <td className="td whitespace-nowrap">{name(t.assigned_to)}</td>
                  <td className="td whitespace-nowrap">{fmtDate(t.due_date)}</td>
                  <td className="td whitespace-nowrap">
                    <span className={`chip ${chipFor(st)}`}>{st === 'problem' ? '!' : st === 'og' ? 'OG' : st === 'od' ? 'OD' : 'Done'}</span>
                    {canWrite && t.status !== 'done' && <form action={setTaskStatus.bind(null, t.id, 'done')} className="mt-1"><button className="btn !min-h-8 !px-2 text-xs">Mark done</button></form>}
                  </td>
                </tr>
              )
            })}
            {!rows.length && <tr><td className="td text-muted" colSpan={6}>No tasks to show.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
