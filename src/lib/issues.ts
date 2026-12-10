export const manilaToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date())

export const HANDLERS = ['German', 'Adrian', 'Daniel'] as const
export const CHANNEL_LABEL = { phone: 'Phone', email: 'Email', in_person: 'In person' } as const
export const BULLETIN_KIND = { blackout: 'Blackout', avoid: 'Avoid', book_early: 'Book early', info: 'Info' } as const
export const PRIORITY_LABEL: Record<number, string> = { 1: 'Urgent and Important', 2: 'Time Sensitive but Less Important', 3: 'Important but Not Time Sensitive', 4: 'Not Urgent' }
export const STATUS_CODE = { done: 'Completed', og: 'Ongoing', problem: 'Ongoing', od: 'Overdue' } as const
export type TaskStatus = 'og' | 'done' | 'problem'

/** OD is never stored: a task past its due date that is not Done shows as OD (and stays OD until it is Done). */
export function effectiveStatus(t: { status: TaskStatus; due_date: string }, today: string): TaskStatus | 'od' {
  return t.status !== 'done' && t.due_date < today ? 'od' : t.status
}

/** Next-up first: overdue, then priority, then due date. Done tasks last. */
export function sortTasks<T extends { status: TaskStatus; due_date: string; priority: number }>(rows: T[], today: string): T[] {
  const rank = (t: T) => (t.status === 'done' ? 2 : effectiveStatus(t, today) === 'od' ? 0 : 1)
  return [...rows].sort((a, b) => rank(a) - rank(b) || a.priority - b.priority || a.due_date.localeCompare(b.due_date))
}

export const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
export const isoDate = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null)

export function bellLabels(t: { status: TaskStatus; due_date: string; assigned_at: string }, today: string, seenAt: number): string[] {
  if (t.status === 'done') return ['Done']
  return [...(Date.parse(t.assigned_at) > seenAt ? ['New'] : []), ...(effectiveStatus(t, today) === 'od' ? ['Overdue'] : [])]
}
