# CS Desk, Step 1: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** CS sees which Welcome and Thank You messages are due, sends them from RAW's own trip dates, and records each once.

**Architecture:** One migration adds `cs_messages`, `cs_templates` and the SQL function `cs_due(date)`, the only place that
decides what is due. One server page, `/cs`, shows it; server actions write to it. Text matching is pure code in `src/lib/cs.ts`.

**Tech Stack:** Next.js 16 App Router and Server Actions, React 19, Supabase Postgres, Tailwind v4, form parsing as in
`tasks/actions.ts`, Vitest + PGlite. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-10-cs-desk-design.md` (this is its step 1; steps 2 and 3 get their own plans)

## Global Constraints

- Work in `~/Documents/raw-booking-tracker` on a new branch `feat/cs-desk`. Leave the untracked `graphify-out/` alone.
- Do not push, merge, deploy or touch the live database without the owner's yes. `main` deploys itself.
- Must be live before **9 Jan 2027**. Migration 0026 goes live before the code; it only adds things, so old code is safe.
- Never match anything by VT reference. Never read or write `bookings.welcome_letter_sent`.
- RLS policies call `(select can('...'))`. Every action calls `revalidatePath`. `'use server'` files export only async functions.
- Dates use `manilaToday()` from `src/lib/issues.ts`. Existing components and tokens only.
- Read the matching guide in `node_modules/next/dist/docs/` before writing Next.js code (AGENTS.md).
- Not in step 1, so show no button or tab for them: Upload report, Log work, Reports, recommendations in the due list.

## Review Focus

1. Trip date moves after the message was sent: the message must not become due again (Task 1).
2. A booking goes from WON to LOST: its unsent items leave the list and its sent record stays (Task 1).
3. A traveller or booking is deleted: the sent record survives with the client's name (Task 1).
4. A blank first name, or the sheet's `[Name]]` typo: the message shows a placeholder to fill, never "Hi ," (Task 2).
5. Two people mark the same client at once: the second is told who already sent it (Task 3).

## Files

| File | Change |
|---|---|
| `supabase/migrations/0026_cs_desk.sql` | New: tables, permissions, `cs_due` |
| `supabase/seeds/cs_templates.sql` | New: the sheet's 56 templates |
| `src/lib/cs.ts` | New: labels, dates, template matching and filling |
| `src/app/(app)/cs/page.tsx` | New: tabs and the Today / Overdue list |
| `src/app/(app)/cs/SentTab.tsx`, `TemplatesTab.tsx` | New: the other two tabs (server components) |
| `src/app/(app)/cs/actions.ts` | New: send, skip, undo, reply, add, template save and delete |
| `src/components/CopyButton.tsx` | New |
| `src/components/Shell.tsx`, `AppFrame.tsx` | Sidebar entry |
| `src/components/DashboardDestination.tsx` | Optional `pick` prop |
| `src/components/Toaster.tsx`, `Modal.tsx`, `src/lib/return-to.ts` | Undo for sends; the `msg` pop-up parameter |
| `src/app/(app)/bookings/[id]/page.tsx` | Messages tab |
| `src/lib/backup.ts` | Two tables |
| `src/app/(app)/help/page.tsx`, `src/components/ListToolbar.tsx`, `HANDOFF.md` | Docs |
| `tests/db.test.ts`, `tests/logic.test.ts` | Tests |

---

### Task 1: Database

**Files:** Create `supabase/migrations/0026_cs_desk.sql`. Modify `src/lib/backup.ts`. Test `tests/db.test.ts`.

**Interfaces, produces:**
- `cs_due(p_to date)` returns rows of `kind, due, booking_id, traveller_id, first_name, surname, destination, trip_code, about`.
- Tables `cs_messages`, `cs_templates` (below). Permissions `cs.desk` (cs, admin) and `cs.manage` (admin).

- [ ] **Step 1: Record the baseline.** `git switch -c feat/cs-desk && npm test && npm run typecheck`. Note the passing count; stop if anything fails.

- [ ] **Step 2: Write the failing tests.** In `tests/db.test.ts`, add `describe('CS desk (0026)')`. Its `beforeAll` adds user
  `cs1` (role `cs`). Each test makes its own WON booking, 2027-04-17 to 2027-04-24, with travellers Ann Lee and Bo Lee, so
  tests do not depend on order. `due(to)` runs `select * from cs_due($1)` as `cs1`, filtered to that booking, by due then first name.

```ts
it('lists one welcome per traveller by trip start and one thank you by trip end', async () => {
  expect(await due('2027-04-16')).toHaveLength(0)
  expect((await due('2027-04-17')).map((r) => r.kind)).toEqual(['welcome', 'welcome'])
  expect(await due('2027-04-24')).toHaveLength(4)
})
it('a message leaves the list once sent, and stays off when the trip moves', async () => {
  // insert Ann's welcome as cs1, then: update bookings set trip_start_date = '2027-04-18'
  expect((await due('2027-04-18')).map((r) => r.first_name)).toEqual(['Bo'])
})
it('refuses a second message of the same kind for one traveller', async () => {
  // a second insert of Ann's welcome
  await expect(again).rejects.toThrow(/unique/)
})
it('a skip needs a reason', async () => { await expect(skipWithNoReason).rejects.toThrow(/check/) })
it('only WON bookings are due, and what was sent stays on record', async () => {
  // send Ann's welcome, then set status = 'lost'
  expect(await due('2027-12-31')).toHaveLength(0)
  expect(sentCount).toBe(1)
})
it('a sent record outlives its booking', async () => {
  // send Ann's welcome, then admin deletes the booking
  expect(row).toMatchObject({ client_name: 'Ann Lee', booking_id: null, traveller_id: null })
})
it('CS and admin write, sales only reads, nobody signs for someone else', async () => {
  // sales insert rejects /row-level security/; cs1 insert with done_by = admin rejects the same; sales select returns rows
})
it('only admins change templates', async () => { /* cs1 insert rejects /row-level security/; admin insert works */ })
it('every change to a message is audited', async () => {
  expect(auditTypes).toEqual(expect.arrayContaining(['cs_message_insert', 'cs_message_update', 'cs_message_delete']))
})
```

- [ ] **Step 3: Run** `npx vitest run tests/db.test.ts`. Expected: the new block fails with `function cs_due(...) does not exist`.

- [ ] **Step 4: Write the migration.**

```sql
-- CS desk, step 1. Spec: docs/superpowers/specs/2026-12-10-cs-desk-design.md
insert into role_permissions (role, permission) values ('cs', 'cs.desk'), ('admin', 'cs.desk'), ('admin', 'cs.manage');

create table cs_messages (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('welcome', 'thanks', 'other')),
  type text check (length(type) <= 100),                 -- what an 'other' message was, e.g. Weather advisory
  state text not null check (state in ('sent', 'skipped')),
  reason text check (length(reason) <= 500),
  booking_id uuid references bookings (id) on delete set null,
  traveller_id uuid references travellers (id) on delete set null,
  client_name text not null check (length(trim(client_name)) > 0),   -- copied, so the record outlives the booking
  destination text check (destination in ('camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp')),
  message_date date not null,
  reply text check (length(reply) <= 5000),
  done_by uuid not null default auth.uid() references app_users (id),
  done_at timestamptz not null default now(),
  unique (traveller_id, kind),                           -- two clicks make one row; nulls do not clash
  check (state = 'sent' or length(trim(coalesce(reason, ''))) > 0),
  check (kind <> 'other' or (length(trim(coalesce(type, ''))) > 0 and traveller_id is null))
);
create index cs_messages_done_idx on cs_messages (done_at desc);
create index cs_messages_booking_idx on cs_messages (booking_id);

create table cs_templates (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('welcome', 'thanks', 'recommendation', 'other')),
  name text not null check (length(trim(name)) > 0),
  codes text[] not null default '{}',                    -- trip-code prefixes, e.g. {JPK}
  words text[] not null default '{}',                    -- words in the trip's description, e.g. {queen charlotte}
  route text, town text,                                 -- recommendations only
  subject text, body text not null check (length(trim(body)) > 0),
  active boolean not null default true
);

-- The one place that decides what is due. Runs as the caller, so row-level security applies.
create function cs_due(p_to date) returns table (kind text, due date, booking_id uuid, traveller_id uuid,
  first_name text, surname text, destination text, trip_code text, about text)
language sql stable security invoker set search_path = public as $$
  select k.kind, k.due, b.id, t.id, t.first_name, t.surname, b.destination, b.trip_code,
         concat_ws(' ', b.trip_description, b.opportunity_name)
  from bookings b
  join travellers t on t.booking_id = b.id
  cross join lateral (values ('welcome', b.trip_start_date), ('thanks', b.trip_end_date)) as k (kind, due)
  where b.status = 'won' and k.due <= p_to
    and not exists (select 1 from cs_messages m where m.traveller_id = t.id and m.kind = k.kind)
$$;
revoke execute on function cs_due(date) from public, anon;
grant execute on function cs_due(date) to authenticated;

create function audit_cs_message() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_events (event_type, actor_id, detail)
  values ('cs_message_' || lower(tg_op), auth.uid(), jsonb_build_object(
    'before', case when tg_op <> 'INSERT' then to_jsonb(old) end,
    'after', case when tg_op <> 'DELETE' then to_jsonb(new) end));
  return null;
end $$;
revoke execute on function audit_cs_message() from public, anon, authenticated;
create trigger audit_cs_message after insert or update or delete on cs_messages
  for each row execute function audit_cs_message();

alter table cs_messages enable row level security;
alter table cs_templates enable row level security;
create policy cs_messages_read on cs_messages for select using ((select can('bookings.read')));
create policy cs_messages_insert on cs_messages for insert with check ((select can('cs.desk')) and done_by = auth.uid());
create policy cs_messages_update on cs_messages for update using ((select can('cs.desk'))) with check ((select can('cs.desk')));
create policy cs_messages_delete on cs_messages for delete using ((select can('cs.desk')));
create policy cs_templates_read on cs_templates for select using ((select can('cs.desk')));
create policy cs_templates_write on cs_templates for all using ((select can('cs.manage'))) with check ((select can('cs.manage')));
revoke all on cs_messages, cs_templates from anon;
revoke truncate on cs_messages, cs_templates from authenticated;
```

- [ ] **Step 5: Add** `'cs_messages', 'cs_templates'` to the end of `BACKUP_TABLES` in `src/lib/backup.ts`.
- [ ] **Step 6: Run** `npm test`. Expected: all pass, including `backs up every table` and `access rules`.
- [ ] **Step 7: Commit** `feat(db): CS messages, templates and what is due`

---

### Task 2: Dates, matching and message text

**Files:** Create `src/lib/cs.ts`. Test `tests/logic.test.ts`.

**Interfaces, produces:**
```ts
export type CsKind = 'welcome' | 'thanks'
export type DueItem = { kind: CsKind; due: string; booking_id: string; traveller_id: string; first_name: string; surname: string; destination: string; trip_code: string | null; about: string }
export type CsTemplate = { id: string; kind: CsKind | 'recommendation' | 'other'; name: string; codes: string[]; words: string[]; route: string | null; town: string | null; subject: string | null; body: string; active: boolean }
export const CS_LABEL = { welcome: 'Welcome', thanks: 'Thank you', other: 'Other' } as const
export function windowEnd(today: string): string                       // Friday returns Sunday, any other day returns itself
export function itemKey(i: Pick<DueItem, 'kind' | 'traveller_id'>): string          // 'welcome:<uuid>'
export function parseItemKey(v: string | undefined): { kind: CsKind; traveller_id: string } | null
export function templatesFor(i: DueItem, all: CsTemplate[]): CsTemplate[]
export function fillText(text: string, first: string, agent: string): { text: string; left: string[] }
export function subjectsOf(subject: string | null): string[]
```

- [ ] **Step 1: Write the failing tests** in `describe('CS desk')`:

```ts
it('Friday looks ahead to Sunday, across a month end too', () => {
  expect(windowEnd('2027-01-08')).toBe('2027-01-10')
  expect(windowEnd('2027-04-30')).toBe('2027-05-02')
  expect(windowEnd('2027-01-09')).toBe('2027-01-09')
})
it('reads only well-formed keys', () => {
  const u = '11111111-1111-4111-8111-111111111111'
  expect(parseItemKey(`welcome:${u}`)).toEqual({ kind: 'welcome', traveller_id: u })
  for (const bad of [undefined, '', 'other:' + u, 'welcome:1', 'welcome:' + u + ',x']) expect(parseItemKey(bad)).toBeNull()
})
// tpl(o) builds an active welcome CsTemplate; item(o) a DueItem with kind 'welcome'
it('a trip-code match beats a word match, which beats a general letter', () => {
  const all = [tpl({ id: 'code', codes: ['JPK'] }), tpl({ id: 'word', words: ['kumano'] }), tpl({ id: 'any' })]
  const ids = (o: object) => templatesFor(item(o), all).map((t) => t.id)
  expect(ids({ trip_code: 'JPK1KK_2027.01.10', about: 'Kumano Kodo' })).toEqual(['code'])
  expect(ids({ trip_code: 'ZZZ1', about: 'The KUMANO Kodo' })).toEqual(['word'])
  expect(ids({ trip_code: null, about: '' })).toEqual(['any'])
})
it('offers only active letters of the right kind', () => {
  expect(templatesFor(item({ trip_code: 'JPK1' }), [tpl({ codes: ['JPK'], active: false }), tpl({ codes: ['JPK'], kind: 'thanks' })])).toEqual([])
})
it('fills names and reports what is left', () => {
  expect(fillText('Hi [First Name], from [PI Agent First Name]. [Destination]', 'ANN', 'Sam Taylor')).toEqual({ text: 'Hi Ann, from Sam. [Destination]', left: ['[Destination]'] })
  expect(fillText('Hi [Name]],', 'Bo', 'Sam').text).toBe('Hi Bo,')
  expect(fillText('Hi [First Name],', '  ', 'Sam')).toEqual({ text: 'Hi [First Name],', left: ['[First Name]'] })
})
it('splits alternative subjects and drops the Title label', () => {
  expect(subjectsOf('Title: \n\nWell done\n\nThank you')).toEqual(['Well done', 'Thank you'])
  expect(subjectsOf(null)).toEqual([])
})
```

- [ ] **Step 2: Run** `npx vitest run tests/logic.test.ts`. Expected: FAIL, `@/lib/cs` not found.
- [ ] **Step 3: Implement.** Codes match with `startsWith` on the upper-cased trip code; words match whole words, ignoring
  case. Only an ALL-CAPS first name is re-cased. `cs.ts` imports nothing server-only, so client code may use it.
- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: pass.
- [ ] **Step 5: Commit** `feat(cs): due dates, letter matching and message text`

---

### Task 3: Saving

**Files:** Create `src/app/(app)/cs/actions.ts`. Modify `src/lib/cs.ts`, `Toaster.tsx`, `Modal.tsx`, `return-to.ts`. Test `tests/logic.test.ts`.

**Interfaces:**
- Consumes: `cs_due`, the tables, `parseItemKey`, `DueItem`.
- Produces, all `(fd: FormData) => Promise<void>`, needing `cs.desk` unless noted:

| Action | Form fields | Result |
|---|---|---|
| `markSent` | `key` | Inserts sent; toast "Sent to NAME" with Undo |
| `skipItem` | `key`, `reason`, `whole` ('1' = every traveller on the booking, same kind) | Inserts skipped |
| `putBack` | `id` | Deletes the row, so it is due again |
| `saveReply` | `id`, `reply` (blank clears) | Updates `reply` only |
| `addMessage` | `type`, `client_name`, `destination` ('' = none), `message_date` | Inserts kind `other`, state `sent` |
| `saveTemplate` (`cs.manage`) | `id` ('' = new), `kind`, `name`, `codes`, `words` (comma-separated), `route`, `town`, `subject`, `body`, `active` | Insert or update |
| `deleteTemplate` (`cs.manage`) | `id` | Deletes |

- [ ] **Step 1: Write the failing tests** for the two helpers behind the actions:

```ts
it('builds one row per due traveller, with the name and date copied', () => {
  expect(messageRows([item({ first_name: 'Ann', surname: 'Lee', due: '2027-01-10', booking_id: 'b1', traveller_id: 't1', destination: 'jp' })], 'skipped', 'Group booking')).toEqual([
    { kind: 'welcome', state: 'skipped', reason: 'Group booking', booking_id: 'b1', traveller_id: 't1', client_name: 'Ann Lee', destination: 'jp', message_date: '2027-01-10' },
  ])
})
it('tells the second person who already sent it', () => {
  expect(takenMessage({ state: 'sent', by: 'Alex', at: '9 Jan, 10:00 am Sydney' })).toBe('Already sent by Alex, 9 Jan, 10:00 am Sydney')
  expect(takenMessage({ state: 'skipped', by: 'Alex', at: '9 Jan, 10:00 am Sydney' })).toBe('Alex marked this Do not send, 9 Jan, 10:00 am Sydney')
  expect(takenMessage(null)).toBe('This is no longer due')
})
```

- [ ] **Step 2: Run.** Expected: FAIL, `messageRows` not exported.
- [ ] **Step 3: Implement** `messageRows(items: DueItem[], state: 'sent' | 'skipped', reason: string | null)` and
  `takenMessage(m: { state: 'sent' | 'skipped'; by: string; at: string } | null): string` in `cs.ts`, then the actions, following `tasks/actions.ts`:
  - A local `done(kind, msg, extra = '')` helper calls `revalidatePath('/cs')`, `revalidatePath('/bookings/[id]', 'page')`, then redirects to `pageUrl('/cs')`. Every action ends in it, errors included.
  - Find the item with `sb.rpc('cs_due', { p_to: '9999-12-31' })` filtered by kind and traveller, so a form cannot invent one. For `whole`, filter by kind and booking and `upsert(rows, { onConflict: 'traveller_id,kind', ignoreDuplicates: true })`.
  - `markSent` uses a plain insert. If the item is no longer due, or the insert returns code `23505`, look the row up and show `takenMessage` as the error (time from `fmtShortTime`).
  - Empty required fields return an error naming the field: "Give a reason", "Name the message", "Name the client", "Enter a date", "Name the template", "Write the message".
- [ ] **Step 4: Undo.** `markSent` redirects with `undo=cs:<row id>`. In `Toaster`, a token starting `cs:` posts `id` to `putBack`; every other token keeps posting to `undoReassign`.
- [ ] **Step 5:** Add `'msg'` to `MODAL_PARAMS` in both `Modal.tsx` and `return-to.ts`.
- [ ] **Step 6: Run** `npm test && npm run typecheck`. Expected: pass, including `every exported action clears cached pages`.
- [ ] **Step 7: Commit** `feat(cs): record, skip and undo messages`

---

### Task 4: The desk (Today and Overdue)

**Files:** Create `src/app/(app)/cs/page.tsx`, `src/components/CopyButton.tsx`. Modify `Shell.tsx`, `AppFrame.tsx`, `DashboardDestination.tsx`.

**Interfaces:**
- Consumes: Tasks 1 to 3.
- Produces: `/cs?tab=today|overdue&dest=<id>`, pop-ups `&msg=<key>` and `&edit=<key>`; `<CopyButton text label />`.

- [ ] **Step 1: Sidebar.** After Tasks, `{ href: '/cs', label: 'CS desk', icon: 'cs' }` when `perms.has('cs.desk')`; icon `Headset`.
- [ ] **Step 2: Destination menu.** `DashboardDestination` gains `pick?: (id: DestinationId | 'all') => string`; when given, every item links there instead. The Dashboard is unchanged. `/cs` reads `parseListDest(sp.dest) ?? 'all'` and never the cookie.
- [ ] **Step 3: Page.** `requirePerm('cs.desk')`. Read in one `Promise.all`:
  - today: `cs_due(windowEnd(today))` with `due >= today`; overdue: the same with `due < today`. Both ordered by due, surname, with an exact count, first 200 rows. Over 200, a line says "Showing the first 200 of N".
  - the next due date after the window; active templates; and WON bookings with no `trip_end_date` that started on or before today.
- [ ] **Step 4: Layout**, as the spec's sketch: title, destination menu, pill tabs copied from `tasks/page.tsx` (Today N, Overdue N; Tasks 5 and 6 add Sent and Templates), then a table in the `complaints/page.tsx` pattern so phones stack it. Columns: Due, Client (links to the booking), Destination, Message, Trip, Actions. Overdue adds an "N days late" `chip-warn`; no letter adds a "No template" chip. Actions per row: `View message` link, `Mark sent` form button, Edit `IconLink`.
- [ ] **Step 5: States.** Copy: "Nothing due today." then "Next: DATE." and, if any, a link "N overdue". Overdue empty: "Nothing overdue." Above the list when needed: a `details` "N bookings have no end date, so no thank you is due", listing links.
- [ ] **Step 6: Pop-ups.** `msg`: each matching letter with its subjects (pick one if several), filled body in `whitespace-pre-wrap`, a Copy button for each, "Still to fill in: …", and Mark sent. No letter: "No letter matches this trip yet." `edit`: reason, tick "Every traveller on this booking", button "Do not send". A key that is no longer due shows "This is no longer due."
- [ ] **Step 7: CopyButton.** Client component; `navigator.clipboard.writeText`, then "Copied" for 2 s in an `aria-live` region. If it fails: "Could not copy. Select the text and copy it."
- [ ] **Step 8: Verify.** `npm test && npm run typecheck && npm run build`. Expected: pass; `/cs` appears in the route list.
- [ ] **Step 9: Commit** `feat(cs): the CS desk, with Today and Overdue`

---

### Task 5: Sent

**Files:** Create `src/app/(app)/cs/SentTab.tsx`. Modify `cs/page.tsx`.

**Interfaces:** Consumes `saveReply`, `putBack`, `addMessage`. Produces `SentTab({ sb, sp, dest, users })`; `tab=sent`; pop-ups `&edit=<message id>` and `&add=1`.

- [ ] **Step 1:** Newest first, 50 a page (`&page=`), filtered in the query by `q` (`client_name` ilike, with `%`, `_` and `\` escaped), `kind`, `who`, `from`/`to` (on `done_at`, Manila days), `reply` (yes/no) and `dest`. Use `ListToolbar`, `FilterGrid`, `FilterDateRange`.
- [ ] **Step 2:** Columns: Sent, Client, Destination, Message (`type` when Other), By, Reply. Skipped rows show a "Not sent" chip with the reason. A deleted booking shows the name without a link.
- [ ] **Step 3:** `edit` pop-up: Reply box and Save; a separate "Put back on the list" button (labelled "Delete" for Other, with a confirm). `+ Add message` pop-up: What was sent, Client name or email, Destination (optional), Date (today).
- [ ] **Step 4: Verify** as Task 4 step 8. **Commit** `feat(cs): sent messages, replies and one-off notices`

---

### Task 6: Templates

**Files:** Create `src/app/(app)/cs/TemplatesTab.tsx`, `supabase/seeds/cs_templates.sql`. Modify `cs/page.tsx`. Test `tests/db.test.ts`.

**Interfaces:** Consumes `saveTemplate`, `deleteTemplate`, `CopyButton`. Produces `TemplatesTab({ sb, sp, canManage })`; `tab=templates`; pop-ups `&edit=<id>` and `&new=1`.

- [ ] **Step 1: Seed.** Build the SQL from the Templates (12) and Recommendation Templates (44) tabs of the `.xlsx` in `~/Documents/booking-tracker/CS Tracker/`, in one transaction, dollar-quoted, doing nothing if `cs_templates` has any row. Welcome letters:

| Letter | codes | words |
|---|---|---|
| Camino | ESC, ESN, ESP, ESI, FRC, POC | |
| Kumano / Nakasendo / Michinoku / Shimanami | JPK / JPN / JPM / JPS | |
| UK all products | UK | |
| NZ Queen Charlotte / Abel Tasman | | queen charlotte / abel tasman |

  Congratulations is `thanks` with no codes or words (every trip). The three reminders are `other`.
- [ ] **Step 2: Test the seed.** Add to the Task 1 block: run the file twice on an empty `cs_templates`; `select count(*)` is 56 both times.
- [ ] **Step 3: Tab.** Search over name, route, town and body. Grouped: Welcome, Thank you, Recommendations (by route), Other. Each is a `details` with Copy. Admins also get New, Edit and Delete (confirm); inactive ones show only to admins, with a chip.
- [ ] **Step 4: Verify** as Task 4 step 8. **Commit** `feat(cs): message templates`

---

### Task 7: Booking page, docs and release

**Files:** Modify `bookings/[id]/page.tsx`, `help/page.tsx`, `ListToolbar.tsx` (`HELP` map), `HANDOFF.md`.

- [ ] **Step 1: Messages tab** after Client issues, badge = number sent. Read-only: message, traveller, when, who, reply, or "Not sent: reason". Empty: "No messages recorded."
- [ ] **Step 2: Docs.** Help topic `cs`, in plain words: the list, Mark sent and Undo, Do not send, replies, and that "Welcome letter sent" on a booking is a different letter. A dated HANDOFF section with the release order below.
- [ ] **Step 3: Verify.** `npm test && npm run typecheck && npm run build`, then **commit** `feat(cs): messages on the booking page, and docs`.
- [ ] **Step 4: Ask the owner before each:** (a) run 0026, (b) run the seed, (c) push and merge.
- [ ] **Step 5: Check on production**, signed in by the owner: as CS the desk shows, as sales it does not; an Australia trip shows "No template"; mark one sent and Undo it; a phone-width look in light and dark.

## Before release, from the owner

**Letters that do not exist yet:** Australia (first trip 9 Jan), Italy, ALPS, Madeira, Japan's JPE and JPD trips, and New
Zealand trips other than Queen Charlotte and Abel Tasman. Without one, the row says "No template" and Mark sent still works.
