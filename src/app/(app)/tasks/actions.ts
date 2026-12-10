'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireDestination } from '@/lib/destination'
import { isoDate, str } from '@/lib/issues'
import { pageUrl } from '@/lib/return-to'
import { requirePerm } from '@/lib/session'

const go = async (kind: 'error' | 'saved', msg: string, extra = ''): Promise<never> => redirect(`${await pageUrl('/tasks')}${extra}${kind}=${encodeURIComponent(msg)}`)

const OTHER = 'This task belongs to another destination. Change destination to work on it'

function parse(fd: FormData) {
  const priority = Number(str(fd, 'priority')), due = isoDate(str(fd, 'due_date')), status = str(fd, 'status') || 'og'
  const task = str(fd, 'task').slice(0, 2000)
  if (![1, 2, 3, 4].includes(priority)) return { error: 'Choose a priority' }
  if (!task) return { error: 'Describe the task' }
  if (!due) return { error: 'Enter a due date' }
  if (!str(fd, 'assigned_to')) return { error: 'Choose who it is assigned to' }
  if (!['og', 'done', 'problem'].includes(status)) return { error: 'Choose a status' }
  return { data: { priority, task, due_date: due, status, assigned_to: str(fd, 'assigned_to'), notes: str(fd, 'notes').slice(0, 4000) || null } }
}

export async function createTask(fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const dest = await requireDestination('/tasks')
  const p = parse(fd)
  if ('error' in p) return go('error', p.error!, 'new=1&')
  const { error } = await sb.from('tasks').insert({ ...p.data!, destination: dest, assigned_by: me.id, updated_by: me.id })
  if (error) return go('error', error.message, 'new=1&')
  revalidatePath('/tasks')
  return go('saved', 'Task added')
}
export async function updateTask(id: string, fd: FormData) {
  const { sb, me } = await requirePerm('bookings.write')
  const dest = await requireDestination('/tasks')
  const p = parse(fd)
  if ('error' in p) return go('error', p.error!)
  const { data, error } = await sb.from('tasks').update({ ...p.data!, updated_by: me.id }).eq('id', id).eq('destination', dest).select('id')
  if (error) return go('error', error.message)
  if (!data?.length) return go('error', OTHER)
  revalidatePath('/tasks')
  return go('saved', 'Task updated')
}
export async function setTaskStatus(id: string, status: 'og' | 'done' | 'problem') {
  const { sb, me } = await requirePerm('bookings.write')
  const dest = await requireDestination('/tasks')
  const { data, error } = await sb.from('tasks').update({ status, updated_by: me.id }).eq('id', id).eq('destination', dest).select('id')
  if (error) return go('error', error.message)
  if (!data?.length) return go('error', OTHER)
  revalidatePath('/tasks')
  return go('saved', status === 'done' ? 'Marked done' : 'Status updated')
}
export async function deleteTask(id: string) {
  const { sb } = await requirePerm('bookings.write')
  const dest = await requireDestination('/tasks')
  const { data, error } = await sb.from('tasks').delete().eq('id', id).eq('destination', dest).select('id')
  if (error) return go('error', error.message)
  if (!data?.length) return go('error', 'Only the person who assigned a task (or an admin) can delete it, while working in its destination')
  revalidatePath('/tasks')
  return go('saved', 'Task deleted')
}
