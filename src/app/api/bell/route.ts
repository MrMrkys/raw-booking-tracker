import { NextResponse } from 'next/server'
import { destinationName, getChosenDestination } from '@/lib/destination'
import { manilaToday, sortTasks } from '@/lib/issues'
import { getSession } from '@/lib/session'
import type { BellData, BellTask } from '@/components/NotificationBell'

const SELECT = 'id,task,due_date,status,priority,assigned_at,booking_id,giver:app_users!tasks_assigned_by_fkey(display_name),doer:app_users!tasks_assigned_to_fkey(display_name)'
const WEEK = 7 * 86_400_000

/** The bell: my open tasks in the chosen destination, and tasks I gave others that were finished this week. */
export async function GET() {
  const s = await getSession()
  if (!s?.me || !s.perms.has('bookings.read')) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const dest = await getChosenDestination()
  if (!dest) return NextResponse.json({ dest: null, name: '', open: [], done: [] } satisfies BellData)
  const tasks = () => s.sb.from('tasks').select(SELECT).eq('destination', dest)
  const [open, done] = await Promise.all([
    tasks().eq('assigned_to', s.me.id).neq('status', 'done').limit(1000),
    tasks().eq('assigned_by', s.me.id).neq('assigned_to', s.me.id).eq('status', 'done')
      .gte('updated_at', new Date(Date.now() - WEEK).toISOString()).order('updated_at', { ascending: false }).limit(20),
  ])
  if (open.error || done.error) return NextResponse.json({ error: 'Could not load tasks' }, { status: 500 })
  return NextResponse.json({
    dest, name: destinationName(dest),
    open: sortTasks(open.data as unknown as BellTask[], manilaToday()), done: done.data as unknown as BellTask[],
  } satisfies BellData)
}
