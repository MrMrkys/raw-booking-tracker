# Notification Bell and Staff Tagging Implementation Plan

> Work through the tasks in order and tick the boxes. Each task ends with passing tests and a commit.

**Goal:** A bell on every page showing my tasks in the chosen destination, and booking notes that can tag staff, which
gives each tagged person a task.

**Spec:** `docs/superpowers/specs/2026-12-10-notification-bell-and-tagging-design.md`

**Approach:** No new tables or packages. `app_users` gains `destinations`; `tasks` gains `booking_id` and `assigned_at`. A trigger keeps
assignees on the team, one SQL function saves a note with its tasks, and one route feeds the bell.

## Constraints

- Work in `~/Documents/raw-booking-tracker` on branch `feat/notification-bell`. Leave the untracked `graphify-out/` alone.
- Do not push, deploy, or touch the live database without the owner's yes.
- Migration `0025` goes live before the code. It is safe with the old code, because everyone starts on every team.
- Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code (AGENTS.md).
- Baseline on 10 Dec 2026: 181 tests pass and the type check is clean.

## Files

| File | Change |
|---|---|
| `supabase/migrations/0025_teams_and_tagging.sql` | New: columns, triggers, `add_tagged_note` |
| `src/lib/types.ts`, `data.ts`, `session.ts` | Staff carry `destinations` |
| `src/app/(app)/admin/users/page.tsx`, `actions.ts` | Team tick boxes |
| `src/app/(app)/tasks/page.tsx`, `actions.ts` | Team-only assignees, destination checks, booking link |
| `src/app/(app)/dashboard/page.tsx` | Overdue count keeps to one destination |
| `src/app/(app)/bookings/[id]/page.tsx`, `bookings/actions.ts` | Tagging |
| `src/lib/issues.ts`, `session-timeout.ts` | `bellLabels`, `isActivity` |
| `src/lib/supabase/proxy.ts` | Bell checks are not activity |
| `src/app/api/bell/route.ts` | New: the bell's data |
| `src/lib/use-popover.ts` | New: open/close behaviour moved out of `AccountMenu` |
| `src/components/NotificationBell.tsx` | New |
| `src/components/AccountMenu.tsx`, `Shell.tsx` | Use the hook; show the bell |
| `src/app/(app)/help/page.tsx`, `specs/003-issues-board-tasks/spec.md` | Docs |
| `tests/db.test.ts`, `tests/logic.test.ts`, `e2e/booking-flow.spec.ts` | Tests |

---

## Task 1: Database

- [ ] **Branch:** `git switch -c feat/notification-bell`

- [ ] **Failing tests.** In `tests/db.test.ts`, `addUser` must put test users on every team, or the existing task test breaks:

```ts
const EVERY_TEAM = ['camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp']
// in addUser, after ids[key] is set:
  await db.query(`update app_users set destinations = $1 where id = $2`, [EVERY_TEAM, ids[key]])
```

Add after the `complaints, bulletin, tasks` block, and import `afterEach` from vitest:

```ts
describe('teams and tagged notes (0025)', () => {
  const team = (who: string, d: string[]) => db.query(`update app_users set destinations = $1 where id = $2`, [d, ids[who]])
  const addTask = (dest: string, to: string) => as('sales', () => db.query<{ id: string }>(
    `insert into tasks (assigned_by,assigned_to,task,due_date,destination) values ($1,$2,'Call hotel','2027-01-05',$3) returning id`, [ids.sales, ids[to], dest]))
  const tag = (booking: string, who: string, people: string[]) => as(who, () => db.query<{ d: string }>(
    `select add_tagged_note($1,'ops','Chase the hotel',$2::uuid[],'2027-01-05') d`, [booking, people]))
  const count = async (table: 'notes' | 'tasks', booking: string) =>
    (await db.query(`select 1 from ${table} where booking_id = $1`, [booking])).rows.length
  const ukBooking = async (vt: string) => {
    const { id } = (await newBooking(vt)).rows[0]
    await db.query(`update bookings set destination = 'uk' where id = $1`, [id])
    return id
  }
  afterEach(async () => { await team('admin', EVERY_TEAM); await team('sales', EVERY_TEAM) })

  it('only a destination\'s team can be assigned its tasks', async () => {
    await team('admin', ['camino'])
    await expect(addTask('uk', 'admin')).rejects.toThrow(/team/)
    const { id } = (await addTask('camino', 'admin')).rows[0]
    await team('admin', ['uk'])   // left the Camino team: can still finish the task, cannot be given it again
    expect((await as('sales', () => db.query(`update tasks set status = 'done', assigned_to = assigned_to where id = $1 returning id`, [id]))).rows).toHaveLength(1)
    await as('sales', () => db.query(`update tasks set assigned_to = $1 where id = $2`, [ids.sales, id]))
    await expect(as('sales', () => db.query(`update tasks set assigned_to = $1 where id = $2`, [ids.admin, id]))).rejects.toThrow(/team/)
  })

  it('a tagged note saves with a task per person, or not at all', async () => {
    const b = await ukBooking('T900')
    expect((await tag(b, 'sales', [ids.admin, ids.sales, ids.sales])).rows[0].d).toBe('uk')
    expect((await db.query<{ body: string }>(`select body from notes where booking_id = $1`, [b])).rows[0].body).toMatch(/^Chase the hotel\n\n@.+, due 5 Jan 2027$/)
    const t = await db.query<{ task: string; destination: string; assigned_by: string }>(`select task, destination, assigned_by from tasks where booking_id = $1`, [b])
    expect(t.rows).toHaveLength(2)
    expect(t.rows[0]).toEqual({ task: 'Chase the hotel', destination: 'uk', assigned_by: ids.sales })
    await team('admin', ['camino'])
    await expect(tag(b, 'sales', [ids.sales, ids.admin])).rejects.toThrow(/team/)
    await expect(tag(b, 'norole', [ids.sales])).rejects.toThrow()
    expect([await count('notes', b), await count('tasks', b)]).toEqual([1, 2])
  })

  it('tasks follow their booking, and outlive it', async () => {
    const b = await ukBooking('T901')
    await tag(b, 'sales', [ids.admin])
    const { id } = (await db.query<{ id: string }>(`select id from tasks where booking_id = $1`, [b])).rows[0]
    const task = async () => (await db.query(`select destination, booking_id from tasks where id = $1`, [id])).rows[0]
    await db.query(`update bookings set destination = 'it' where id = $1`, [b])
    expect(await task()).toEqual({ destination: 'it', booking_id: b })
    await db.query(`delete from bookings where id = $1`, [b])
    expect(await task()).toEqual({ destination: 'it', booking_id: null })
  })
})
```

- [ ] **Run** `npx vitest run tests/db.test.ts`. Expect failures: no `destinations` column.

- [ ] **Write** `supabase/migrations/0025_teams_and_tagging.sql`:

```sql
-- Destination teams, tasks linked to bookings, and notes that tag staff.
-- Spec: docs/superpowers/specs/2026-12-10-notification-bell-and-tagging-design.md

alter table app_users add column destinations text[] not null default '{}'
  check (destinations <@ array['camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp']);
-- Everyone starts on every team so nobody loses the ability to be assigned work. Admins untick in Admin > Users.
update app_users set destinations = array['camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp'];

alter table tasks
  add column booking_id uuid references bookings (id) on delete set null,
  add column assigned_at timestamptz not null default now();
create index tasks_booking_idx on tasks (booking_id);
-- touch_tasks off, or every task would look edited today by nobody.
alter table tasks disable trigger touch_tasks;
update tasks set assigned_at = created_at;
alter table tasks enable trigger touch_tasks;

-- Only new assignments are checked, so a task held by someone who left the team can still be finished.
create function check_task_assignee() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from app_users where id = new.assigned_to and active and role is not null and new.destination = any (destinations)) then
    raise exception 'That person is not on the team for this destination';
  end if;
  new.assigned_at := now();
  return new;
end $$;
revoke execute on function check_task_assignee() from public, anon, authenticated;
create trigger task_assignee_new before insert on tasks for each row execute function check_task_assignee();
create trigger task_assignee_changed before update of assigned_to on tasks
  for each row when (old.assigned_to is distinct from new.assigned_to) execute function check_task_assignee();

-- As 0022, plus tasks.
create or replace function follow_booking_destination() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update complaints set destination = new.destination where booking_id = new.id;
  update tasks set destination = new.destination where booking_id = new.id;
  return null;
end $$;

-- Notes cannot be deleted, so a note and the tasks it promises are saved together or not at all.
-- Runs as the caller: row-level security still decides who may write. Returns the booking's destination.
create function add_tagged_note(p_booking uuid, p_category note_category, p_body text, p_people uuid[], p_due date) returns text
language plpgsql security invoker set search_path = public as $$
declare dest text; names text;
begin
  select destination into dest from bookings where id = p_booking;
  if not found then raise exception 'Booking not found'; end if;
  select string_agg('@' || display_name, ', ' order by display_name) into names from app_users where id = any (p_people);
  insert into notes (booking_id, category, body, author_id)
  values (p_booking, p_category, p_body || E'\n\n' || names || ', due ' || to_char(p_due, 'FMDD Mon YYYY'), auth.uid());
  insert into tasks (priority, assigned_by, assigned_to, updated_by, task, due_date, destination, booking_id)
  select 3, auth.uid(), person, auth.uid(), left(p_body, 2000), p_due, dest, p_booking
  from (select distinct unnest(p_people) as person) p;
  return dest;
end $$;
revoke execute on function add_tagged_note(uuid, note_category, text, uuid[], date) from public, anon;
grant execute on function add_tagged_note(uuid, note_category, text, uuid[], date) to authenticated;
```

With no people or no date, the note body becomes null and the insert is refused, so neither needs its own check.

- [ ] **Run** `npm test`. Expect all to pass.
- [ ] **Commit:** `feat(db): destination teams, booking tasks and tagged notes`

---

## Task 2: Teams in Admin > Users

- [ ] **Types.** In `types.ts` add `destinations: string[]` to `StaffUser`. Add `,destinations` to the `app_users` selects in
  `data.ts` (`fetchRefs`) and `session.ts` (`getSession`).

- [ ] **Page** (`admin/users/page.tsx`). Import `DESTINATIONS` from `@/lib/destination`. Add `<th className="th">Teams</th>`
  before Active in the main table only (not Waiting for first sign-in), and this cell in the same place:

```tsx
<td className="td stack-full">
  <span role="group" aria-label={`Teams for ${u.display_name}`} className="flex flex-wrap gap-x-3 gap-y-1">
    {DESTINATIONS.map((d) => (
      <label key={d.id} className="flex items-center gap-1.5 whitespace-nowrap">
        <input form={f} type="checkbox" name={`dest_${u.id}`} value={d.id} defaultChecked={u.destinations.includes(d.id)} />{d.name}
      </label>
    ))}
  </span>
</td>
```

Add to the intro paragraph: `Teams are the destinations where someone can be given tasks or tagged in notes. A new person has none until you tick one.`

- [ ] **Save** (`admin/users/actions.ts`, `saveAllUsers`). Without the comparison below, a change of team alone is never saved:

```ts
import { DESTINATIONS } from '@/lib/destination'
// select: 'id,role,active,initials,destinations'; add destinations: string[] to both inline types
const picked = fd.getAll(`dest_${id}`)
const destinations = DESTINATIONS.map((d) => d.id).filter((d) => picked.includes(d))
// add to the "unchanged" condition:
&& cur.destinations.length === destinations.length && destinations.every((d) => cur.destinations.includes(d))
// add destinations to changes.push({...}) and to .update({...})
```

- [ ] **Run** `npm run typecheck && npm test`.
- [ ] **Commit:** `feat(users): choose each person's destination teams`

---

## Task 3: Keep tasks to one destination

- [ ] **Actions** (`tasks/actions.ts`). Replace the `getDestination` import with `requireDestination`, and start `createTask`,
  `updateTask`, `setTaskStatus` and `deleteTask` with this after `requirePerm`:

```ts
const dest = await requireDestination('/tasks')
```

  - `createTask`: `destination: dest`.
  - `updateTask`, `setTaskStatus`: end the query `.eq('id', id).eq('destination', dest).select('id')`, take `data`, and after
    the error check:

```ts
if (!data?.length) return go('error', 'This task belongs to another destination. Change destination to work on it')
```

  - `deleteTask`: add `.eq('destination', dest)`. Change its refusal to `Only the person who assigned a task (or an admin)
    can delete it, while working in its destination`.

- [ ] **Page** (`tasks/page.tsx`):

```tsx
const staff = users.filter((u) => u.active && u.role && u.destinations.includes(dest))
```

  - Add `booking_id` to the select and `booking_id: string | null` to `Task`.
  - New task select: someone off the team must not silently get the first name in the list.

```tsx
<select id="assigned_to" name="assigned_to" required defaultValue={staff.some((u) => u.id === me.id) ? me.id : ''} className="input">
  <option value="" disabled>Choose</option>{staff.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}</select>
```

  - Edit select: keep the current person listed even if they left the team, or saving would reassign the task.

```tsx
{!staff.some((u) => u.id === t.assigned_to) && <option value={t.assigned_to}>{name(t.assigned_to)}</option>}
```

  - Under the task text: `{t.booking_id && <Link href={`/bookings/${t.booking_id}?tab=notes`} className="text-xs underline text-accent">View booking</Link>}`

- [ ] **Dashboard** (`dashboard/page.tsx`). Import `destinationName`; use `taskQ.eq('destination', dest)` in both views; replace the tile:

```ts
{ label: all ? `Overdue tasks, ${destinationName(dest)}` : 'Overdue tasks', n: overdueTasks.length, title: `${tasks.length} open in all`, href: '/tasks', icon: ListTodo, hot: overdueTasks.length > 0 },
```

  Change the comment above `allSub` to say only issues lack a list across destinations.

- [ ] **Run** `npm run typecheck && npm test`.
- [ ] **Commit:** `feat(tasks): keep tasks and assignees to one destination`

---

## Task 4: Tag staff in a note

- [ ] **Action** (`bookings/actions.ts`). Import `destinationLabel` from `@/lib/destination` and `isoDate, str` from
  `@/lib/issues`. Errors are now returned so `ActionForm` keeps the typed note:

```ts
export async function addNote(id: string, fd: FormData): Promise<FormResult> {
  const { sb, me } = await requirePerm('bookings.write')
  const n = noteSchema.safeParse(Object.fromEntries(fd))
  if (!n.success) return { error: firstIssue(n.error), field: 'body' }
  const people = [...new Set(fd.getAll('tag').map(String))]
  if (!people.length) {
    const { error } = await sb.from('notes').insert({ ...n.data, booking_id: id, author_id: me.id })
    return error ? { error: error.message } : back(id, 'saved', 'Note added')
  }
  const due = isoDate(str(fd, 'due_date'))
  if (!due) return { error: 'Enter a due date for the people you ticked', field: 'due_date' }
  const { data: who } = await sb.from('app_users').select('display_name').in('id', people).order('display_name')
  const { data: dest, error } = await sb.rpc('add_tagged_note', { p_booking: id, p_category: n.data.category, p_body: n.data.body, p_people: people, p_due: due })
  if (error) return { error: error.message }
  revalidatePath('/tasks')
  return back(id, 'saved', `Note added. Task created in ${destinationLabel(dest)} for ${(who ?? []).map((u) => u.display_name).join(', ')}`)
}
```

- [ ] **Form** (`bookings/[id]/page.tsx`). Import `ActionForm`; after `staff`:

```ts
const team = staff.filter((u) => u.destinations.includes(b.destination))
```

  Replace the note `<form ...>` tags. The key empties the form after a save, because `ActionForm` keeps what was typed:

```tsx
<ActionForm key={noteRows.length} id="note-form" action={A.addNote.bind(null, id)} className="grid md:grid-cols-[11rem_1fr_auto] gap-2 items-end">
```

  Add after the `note-help` paragraph:

```tsx
{team.length > 0 && (
  <fieldset className="md:col-start-2 md:col-span-2 grid gap-2">
    <legend className="label">Needs action from (optional)</legend>
    <div className="flex flex-wrap gap-x-4">
      {team.map((u) => <label key={u.id} className="flex items-center gap-2 min-h-11"><input type="checkbox" name="tag" value={u.id} />{u.display_name}</label>)}
    </div>
    <div className="max-w-48"><label className="label" htmlFor="tag-due">Due date</label><input id="tag-due" name="due_date" type="date" aria-describedby="tag-help" className="input" /></div>
    <p id="tag-help" className="text-xs text-muted">Each person you tick gets a task in {destinationLabel(b.destination)}. A due date is needed when you tick anyone.</p>
  </fieldset>
)}
```

  Import `destinationLabel` from `@/lib/destination`.

- [ ] **Run** `npm run typecheck && npm test`.
- [ ] **Commit:** `feat(bookings): tag staff in a note to give them a task`

---

## Task 5: The bell

- [ ] **Failing tests** in `tests/logic.test.ts`:

```ts
import { bellLabels } from '@/lib/issues'
import { isActivity } from '@/lib/session-timeout'
describe('bell', () => {
  const t = { status: 'og' as const, due_date: '2026-12-12', assigned_at: '2026-12-10T02:00:00+00:00' }
  const before = Date.parse('2026-12-10T01:00:00Z'), after = Date.parse('2026-12-10T03:00:00Z')
  it('labels new, overdue and done tasks', () => {
    expect(bellLabels(t, '2026-12-10', before)).toEqual(['New'])
    expect(bellLabels(t, '2026-12-10', after)).toEqual([])
    expect(bellLabels(t, '2026-12-13', before)).toEqual(['New', 'Overdue'])
    expect(bellLabels({ ...t, status: 'done' }, '2026-12-13', before)).toEqual(['Done'])
  })
  it('checking the bell does not keep a session alive', () => {
    expect(isActivity('/api/bell', false)).toBe(false)
    expect(isActivity('/bookings', true)).toBe(false)
    expect(isActivity('/bookings', false)).toBe(true)
  })
})
```

- [ ] **Run** `npx vitest run tests/logic.test.ts -t bell`. Expect failure.

- [ ] **`src/lib/issues.ts`:**

```ts
export function bellLabels(t: { status: TaskStatus; due_date: string; assigned_at: string }, today: string, seenAt: number): string[] {
  if (t.status === 'done') return ['Done']
  return [...(Date.parse(t.assigned_at) > seenAt ? ['New'] : []), ...(effectiveStatus(t, today) === 'od' ? ['Overdue'] : [])]
}
```

- [ ] **`src/lib/session-timeout.ts`:**

```ts
/** Requests nobody made on purpose (link prefetches, the bell checking for tasks) must not keep a session alive. */
export const isActivity = (path: string, prefetch: boolean) => !prefetch && path !== '/api/bell'
```

- [ ] **`src/lib/supabase/proxy.ts`:** import `isActivity`; `const prefetch = !!request.headers.get('next-router-prefetch') || ...`
  (keep the rest of that line); change `if (!prefetch && (` to `if (isActivity(path, prefetch) && (`; update the comment above.
  The idle and maximum checks stay as they are.

- [ ] **`src/app/api/bell/route.ts`:**

```ts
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
```

- [ ] **`src/lib/use-popover.ts`**, moved from `AccountMenu` and now also focusing a first link:

```ts
'use client'
import { useEffect, useRef, useState } from 'react'

/** A button that opens a small panel: focus moves in, and Escape or a press outside closes it. */
export function usePopover() {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    root.current?.querySelector<HTMLElement>('[role=dialog] :is(a, button)')?.focus()
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); trigger.current?.focus() } }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key) }
  }, [open])
  return { open, setOpen, root, trigger }
}
```

  In `AccountMenu.tsx`, replace the state, refs and effect with `const { open, setOpen, root, trigger } = usePopover()`.

- [ ] **`src/components/NotificationBell.tsx`:**

```tsx
'use client'
import { Bell } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { fmtDate } from '@/lib/format'
import { bellLabels, manilaToday, type TaskStatus } from '@/lib/issues'
import { usePopover } from '@/lib/use-popover'

type Person = { display_name: string } | null
export type BellTask = { id: string; task: string; due_date: string; status: TaskStatus; priority: number; assigned_at: string; booking_id: string | null; giver: Person; doer: Person }
export type BellData = { dest: string | null; name: string; open: BellTask[]; done: BellTask[] }

const ACTIVE = 5 * 60_000
/** When the person last did anything, as IdleGuard records it. */
const lastActive = () => { try { return Number(localStorage.getItem('ra:last')) } catch { return Date.now() } }

/** The bell on every page: my tasks in the chosen destination. On phones it stays at the top right; on desktop it sits above the account button. */
export function NotificationBell() {
  const path = usePathname(), query = useSearchParams().toString()
  const { open, setOpen, root, trigger } = usePopover()
  const [data, setData] = useState<BellData | null>(null)
  const [seen, setSeen] = useState(0)

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/bell', { cache: 'no-store' })
      if (r.ok && !r.redirected) setData(await r.json())
    } catch { /* keep the last list */ }
  }, [])
  // The layout does not re-render on navigation. The query changes after a save too, so a finished task leaves at once.
  useEffect(() => { void load() }, [load, path, query])
  useEffect(() => {
    // Close to the idle limit a request would end the session before IdleGuard warns, so check only while someone is active.
    const check = () => { if (!document.hidden && Date.now() - lastActive() < ACTIVE) void load() }
    const id = setInterval(check, 60_000)
    window.addEventListener('focus', check)
    return () => { clearInterval(id); window.removeEventListener('focus', check) }
  }, [load])

  const toggle = () => {
    if (!open && data?.dest) {
      const key = `bell:${data.dest}`
      try { setSeen(Number(localStorage.getItem(key))); localStorage.setItem(key, String(Date.now())) } catch {}
    }
    setOpen(!open)
  }

  const n = data?.open.length ?? 0
  const today = manilaToday()
  const items = data ? [...data.open, ...data.done] : []
  return (
    <div ref={root} className="fixed z-40 right-[4.25rem] top-3 md:top-auto md:right-4 md:bottom-[4.5rem] md:mb-[env(safe-area-inset-bottom)]">
      {open && (
        <div role="dialog" aria-label="Notifications" className="card raised card-strong fixed inset-x-3 top-16 md:absolute md:inset-x-auto md:top-auto md:right-0 md:bottom-full md:mb-3 md:w-80 max-h-[60vh] overflow-y-auto">
          <p className="p-4 pb-2 font-medium">{data?.dest ? `Your tasks, ${data.name}` : 'Notifications'}</p>
          {data?.dest && items.length > 0 && (
            <ul>
              {items.map((t) => (
                <li key={t.id} className="border-t border-line">
                  {/* A plain link: the booking's tabs ignore a new ?tab= when that booking is already open. */}
                  <a href={t.booking_id ? `/bookings/${t.booking_id}?tab=notes` : '/tasks'} className="block px-4 py-3 hover:bg-[var(--hover)]">
                    <span className="flex flex-wrap gap-1">{bellLabels(t, today, seen).map((l) => <span key={l} className={`chip ${l === 'Overdue' ? 'chip-warn' : l === 'Done' ? 'chip-ok' : ''}`}>{l}</span>)}</span>
                    <span className="block line-clamp-2 break-words">{t.task}</span>
                    <span className="block text-xs text-muted">{t.status === 'done' ? `Finished by ${t.doer?.display_name ?? 'Unknown'}` : `From ${t.giver?.display_name ?? 'Unknown'}, due ${fmtDate(t.due_date)}`}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {data?.dest && !items.length && <p className="px-4 pb-3 text-muted">Nothing waiting for you.</p>}
          {!data && <p className="px-4 pb-3 text-muted">Could not load your tasks yet.</p>}
          <div className="border-t border-line p-2">
            {data && !data.dest
              ? <a href={`/destinations?back=${encodeURIComponent(path)}`} className="nav-link">Pick a destination to see your tasks</a>
              : <Link href="/tasks" onClick={() => setOpen(false)} className="nav-link">See all tasks</Link>}
          </div>
        </div>
      )}
      <button ref={trigger} type="button" onClick={toggle} aria-expanded={open} aria-haspopup="dialog" aria-label={n ? `Notifications, ${n} open ${n === 1 ? 'task' : 'tasks'}` : 'Notifications'}
        className="glass raised relative grid place-items-center size-11 rounded-full cursor-pointer text-ink transition-colors hover:border-[var(--ink)]">
        <Bell size={18} aria-hidden />
        {n > 0 && <span aria-hidden className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[var(--accent)] px-1 text-xs font-semibold leading-5 text-[var(--accent-ink)] tabular-nums">{n > 99 ? '99+' : n}</span>}
      </button>
    </div>
  )
}
```

- [ ] **`Shell.tsx`:** before `<AccountMenu>`, add `<Suspense><NotificationBell /></Suspense>` (import `Suspense` from react).
  `useSearchParams` needs the Suspense, as `PendingForms` already does.

- [ ] **Run** `npm run typecheck && npm test && npm run build`.
- [ ] **Commit:** `feat: notification bell on every page`

---

## Task 6: Docs, checks and release

- [ ] **Help** (`help/page.tsx`): in the admin topic add a line on Teams. Add to `tasks`:
  `'The bell shows your open tasks for the destination you are working in, on every page.'`,
  `'Tick people under a booking note to give them a task. Only people on that destination\'s team can be given its tasks.'`
- [ ] **`specs/003-issues-board-tasks/spec.md` line 9:** drop "notifications" from Not built.
- [ ] **Browser test** in `e2e/booking-flow.spec.ts`. First change its stale `/Save note/` to `/Add note/`. Then add:

```ts
test('the bell stays on every page and keeps to one destination', async ({ page }) => {
  const task = `E2E bell ${Date.now()}`
  await signIn(page)
  const bell = page.getByRole('button', { name: /^Notifications/ })
  await page.goto('/destination?to=uk&back=/tasks')
  await page.goto('/tasks?new=1')
  await page.getByLabel('Assigned to').selectOption({ label: await page.getByRole('button', { name: /^Account menu for/ }).getAttribute('title') ?? '' })
  await page.getByLabel('Due date').fill('2030-01-05')
  await page.getByLabel('Task', { exact: true }).fill(task)
  await page.getByRole('button', { name: 'Assign task' }).click()
  await expect(page.getByRole('cell', { name: task })).toBeVisible()
  const listed = page.getByRole('dialog', { name: 'Notifications' }).getByText(task)
  await page.getByRole('link', { name: 'Help', exact: true }).first().click()
  await expect(page).toHaveURL(/\/help/)
  await bell.click()
  await expect(listed).toBeVisible()
  await page.goto('/destination?to=camino&back=/dashboard')
  const loaded = page.waitForResponse('**/api/bell')
  await page.reload()
  await loaded
  await bell.click()
  await expect(page.getByRole('dialog', { name: 'Notifications' }).getByText(/Camino Route/)).toBeVisible()
  await expect(listed).toHaveCount(0)
  await page.goto('/destination?to=uk&back=/tasks')
  page.once('dialog', (d) => d.accept())
  await page.getByRole('row', { name: new RegExp(task) }).getByRole('button', { name: 'Delete task' }).click()
})
```

  It runs only with the E2E settings and a test database that has `0025`. If those are not available, say it was not run.

- [ ] **Run** `npm run typecheck && npm test && npm run build`.
- [ ] **Commit:** `docs: bell, tagging and teams; browser test`
- [ ] **Check by hand**, on a test database with `0025`. Check which project `.env.local` points to first. Never save test
  data to the live project.
  - [ ] Bell stays while changing pages, on a computer and at phone width. It covers no control and the account panel still opens.
  - [ ] On a phone, the bell stays visible while scrolling.
  - [ ] In Camino, open a UK booking and tag someone: the task is UK only, and the message says so.
  - [ ] Tick a person with no date: the error shows and the note text is still there. After a good save the form is empty.
  - [ ] Finish a task: the bell count drops straight away.
  - [ ] From a booking's own page, a bell item for that booking opens its Notes tab.
  - [ ] Leave a screen idle past the limit: the warning shows, then it signs out.
- [ ] **Release, each step only on the owner's yes:**
  1. Apply `0025` to the live database.
  2. Merge and deploy.
  3. The owner unticks teams in Admin > Users. Until then anyone can be assigned to any destination.

Undoing it: revert the code. The database changes can stay, as the old code works with them.

## Skipped on purpose

Typing @ to tag, instant push updates, alert history, email alerts, and remembering "new" across devices. None was asked for.
