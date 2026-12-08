# Booking End Date Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Store each booking's last walk day (`trip_end_date`) from Insightly, keep it synced, and fill it for existing linked bookings.

**Architecture:** One nullable date column, added to the Insightly-owned field lists (TS mapping + `apply_insightly_update`), so the existing webhook/sweep rules sync it. Duration is derived by a helper. A batched admin action fills existing bookings through the same RPC.

**Tech Stack:** Next.js 16 App Router + Server Actions, React 19, TypeScript, zod 4, Supabase (Postgres), Vitest + PGlite.

**Spec:** `docs/superpowers/specs/2026-12-09-booking-end-date-design.md`

## Global Constraints

- Insightly source field: `OPPORTUNITY_FIELD_24` (Return / End date), read the same way as the start date (`day()` in `src/lib/insightly.ts`).
- Column `trip_end_date`, label "Trip end date".
- Duration = `end − start + 1` days (sample 45757330: `2027-03-31` → `2027-04-09` = 10).
- Blank in Insightly never clears the app value; the app never writes to Insightly.
- Migration `0024` is applied by hand in Supabase **before** the code deploys. No push to `main` or deploy without the owner.
- Work on branch `feat/booking-end-date`.

## Review Focus

1. End date before start date in Insightly → not stored; "please check" note + needs-review (Task 2 test `end before start is flagged, not copied`; Task 4 backfill flags too).
2. One-day trip (end = start) → stored, duration 1 (Task 1 `same day is 1`).
3. Admin types an end date before the start date → save refused (Task 3 `end date before start is refused`).
4. Backfill run twice → second run changes nothing (Task 3 `unchanged` assertion; Task 5 only selects blank end dates).
5. Old-sheet booking linked only through its lead traveller's opportunity → that opportunity is read (Task 5 `uses lead traveller's opportunity when booking has none`).

---

### Task 1: Duration helper

**Files:**
- Modify: `src/lib/dates.ts` (beside `daysBetween`, line ~64)
- Test: `tests/logic.test.ts` (in `describe('date rules (FR-022, FR-093)')`)

**Interfaces:**
- Produces: `tripDays(start: string | null | undefined, end: string | null | undefined): number | null`

- [ ] **Step 1: Write the failing test**

```ts
it('tripDays counts both ends', () => {
  expect(tripDays('2027-03-31', '2027-04-09')).toBe(10)
  expect(tripDays('2027-03-31', '2027-03-31')).toBe(1) // same day is 1
  expect(tripDays('2027-03-31', null)).toBeNull()
  expect(tripDays(null, '2027-04-09')).toBeNull()
  expect(tripDays('2027-04-09', '2027-03-31')).toBeNull() // end before start
})
```

- [ ] **Step 2: Run** `npx vitest run tests/logic.test.ts -t tripDays` → FAIL (not exported).
- [ ] **Step 3: Implement** with `daysBetween(start, end) + 1`; null when either is missing or end < start.
- [ ] **Step 4: Run** the same → PASS.
- [ ] **Step 5: Commit** `feat: tripDays helper for trip length`

### Task 2: Map the end date from Insightly

**Files:**
- Modify: `src/lib/insightly.ts` (`INSIGHTLY_BOOKING_FIELDS` line ~105; `ownedFields` right after `put('trip_start_date', start)` line ~169)
- Test: `tests/logic.test.ts` (in `describe('Insightly sync: owned fields (spec 004)')`, reusing its `f`, `x`, `users`)

**Interfaces:**
- Produces: `ownedFields(...).booking.trip_end_date: 'YYYY-MM-DD'` when valid; `'trip_end_date'` in `INSIGHTLY_BOOKING_FIELDS`; the check text below.

- [ ] **Step 1: Write the failing tests**

```ts
it('maps the Return / End date', () => {
  const o = ownedFields({ ...x, flat: { ...f, OPPORTUNITY_FIELD_24: '2027-09-11T00:00:00Z' } }, users)
  expect(o.booking.trip_end_date).toBe('2027-09-11')
  expect(INSIGHTLY_BOOKING_FIELDS).toContain('trip_end_date')
})
it('blank end date is left out', () => {
  expect('trip_end_date' in ownedFields({ ...x, flat: { ...f, OPPORTUNITY_FIELD_24: null } }, users).booking).toBe(false)
})
it('end before start is flagged, not copied', () => {
  const o = ownedFields({ ...x, flat: { ...f, OPPORTUNITY_FIELD_24: '2027-08-30' } }, users)
  expect('trip_end_date' in o.booking).toBe(false)
  expect(o.checks).toContain('the Insightly end date (2027-08-30) is before the trip start date (2027-09-02); not copied')
})
```

- [ ] **Step 2: Run** `npx vitest run tests/logic.test.ts -t "end date|End date"` → FAIL.
- [ ] **Step 3: Implement.** Add `'trip_end_date'` to `INSIGHTLY_BOOKING_FIELDS`. In `ownedFields`: `const end = day(f.OPPORTUNITY_FIELD_24)`; if `end && start && end < start` push exactly the check text above, else `put('trip_end_date', end)`. Checks already turn into the note + needs-review on create (`mapOpportunity`) and update (`insightly-sync.ts`).
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: map Insightly Return/End date to trip_end_date`

### Task 3: Column, RPC, types, form

**Files:**
- Create: `supabase/migrations/0024_trip_end_date.sql`
- Modify: `src/lib/types.ts` (Booking, after `trip_start_date`), `src/lib/schemas.ts` (`bookingSchema`), `src/lib/domain.ts` (`DATE_LABEL` source list, line ~66), `src/lib/dates.ts` (`validateDates`), `src/lib/history-text.ts` (line 7), `src/components/BookingFields.tsx` (after Trip start date, line ~62)
- Test: `tests/db.test.ts` (in `describe('Insightly sync (spec 004)')`, using its `apply`/`val` helpers and a seeded booking id from that block), `tests/logic.test.ts` (date rules)

**Interfaces:**
- Consumes: Task 2's `trip_end_date` patch key.
- Produces: `bookings.trip_end_date date null`; `apply_insightly_update` accepts `trip_end_date`; `Booking.trip_end_date: string | null`.

- [ ] **Step 1: Write the failing tests**

```ts
// db.test.ts
it('syncs trip_end_date like other owned fields', async () => {
  expect(await apply(id, { trip_end_date: '2027-04-09' })).toContain('trip_end_date')
  expect(await val(id, 'trip_end_date')).toBe('2027-04-09')
  expect(await apply(id, { trip_end_date: '2027-04-09' })).toEqual([]) // unchanged
})
// logic.test.ts
it('end date before start is refused', () => {
  expect(validateDates({ trip_start_date: '2027-04-09', trip_end_date: '2027-03-31' })).toContain('Trip end is before trip start')
})
```

- [ ] **Step 2: Run** `npm test` → both FAIL.
- [ ] **Step 3: Migration.** `alter table bookings add column trip_end_date date;` then `create or replace function apply_insightly_update(p_booking uuid, p_patch jsonb, p_lead jsonb)` copied verbatim from `0018_insightly_sync.sql` with `'trip_end_date'` added to `owned`. Same signature, so grants are kept. History logging (`log_changes`) is generic and needs nothing.
- [ ] **Step 4: App code.** `types.ts`: `trip_end_date: string | null`. `schemas.ts`: `trip_end_date: date` (existing optional-date validator). `domain.ts`: add `{ key: 'trip_end_date', label: 'Trip end' }` to the list feeding `DATE_LABEL`. `validateDates`: `before('trip_end_date', 'trip_start_date')`. `history-text.ts`: `trip_end_date: 'Trip end date'`. `BookingFields.tsx`: `<Field label="Trip end date" name="trip_end_date" owned={f('trip_end_date')}>{txt(o, 'trip_end_date', b.trip_end_date, { type: 'date' })}</Field>` right after Trip start date. Check that the save path in `bookings/actions.ts` already rejects on `validateDates`; if it only warns, match whatever it does for the other `before` rules.
- [ ] **Step 5: Run** `npm test && npm run typecheck` → PASS.
- [ ] **Step 6: Commit** `feat: trip_end_date column, sync RPC and booking form field`

### Task 4: Backfill logic

**Files:**
- Create: `src/lib/end-date-backfill.ts`
- Modify: `src/lib/insightly-sync.ts` (export the existing `flag(sb, booking, checks)`)
- Test: `tests/logic.test.ts` (new `describe('end date backfill')`)

**Interfaces:**
- Consumes: `fetchOpportunity`, `ownedFields`, `type Fetched` from `src/lib/insightly.ts`; `flag` from `src/lib/insightly-sync.ts`; RPC `apply_insightly_update`.
- Produces:
  - `type EndRow = { booking_id: string; opportunity_id: number; trip_start_date: string }`
  - `type EndResult = 'filled' | 'would_fill' | 'blank' | 'before_start' | 'unchanged'`
  - `endDateFor(x: Fetched, start: string): { end: string | null; check: string | null }` (pure)
  - `pickOpportunity(b: { insightly_id: number | null; travellers: { is_lead: boolean; insightly_id: number | null }[] }): number | null` (pure)
  - `backfillRow(sb: SupabaseClient, row: EndRow, dry: boolean, fetch?: (id: number) => Promise<Fetched>): Promise<EndResult>`

- [ ] **Step 1: Write the failing tests**

```ts
const fx = (v: unknown) => ({ flat: { OPPORTUNITY_FIELD_24: v, OPPORTUNITY_FIELD_3: '2027-03-31' }, contact: null, ownerEmail: null, agency: null })
it('endDateFor', () => {
  expect(endDateFor(fx('2027-04-09T00:00:00Z'), '2027-03-31')).toEqual({ end: '2027-04-09', check: null })
  expect(endDateFor(fx(null), '2027-03-31')).toEqual({ end: null, check: null })
  expect(endDateFor(fx('2027-03-01'), '2027-03-31').end).toBeNull()
  expect(endDateFor(fx('2027-03-01'), '2027-03-31').check).toMatch(/before the trip start date/)
})
it("uses lead traveller's opportunity when booking has none", () => {
  expect(pickOpportunity({ insightly_id: 5, travellers: [{ is_lead: true, insightly_id: 9 }] })).toBe(5)
  expect(pickOpportunity({ insightly_id: null, travellers: [{ is_lead: false, insightly_id: 3 }, { is_lead: true, insightly_id: 9 }] })).toBe(9)
  expect(pickOpportunity({ insightly_id: null, travellers: [] })).toBeNull()
})
it('backfillRow dry run writes nothing', async () => {
  const rpc = vi.fn(), from = vi.fn()
  const r = await backfillRow({ rpc, from } as never, { booking_id: 'b', opportunity_id: 1, trip_start_date: '2027-03-31' }, true, async () => fx('2027-04-09') as never)
  expect(r).toBe('would_fill')
  expect(rpc).not.toHaveBeenCalled(); expect(from).not.toHaveBeenCalled()
})
```

- [ ] **Step 2: Run** `npx vitest run tests/logic.test.ts -t "end date backfill"` → FAIL.
- [ ] **Step 3: Implement.** `endDateFor`: compare against the booking's own `start` (the tracker's date, not Insightly's); read the date via `ownedFields({ ...x, flat: { ...x.flat, OPPORTUNITY_FIELD_3: start } }, []).booking.trip_end_date` and its check, so the parsing and check text stay in one place. `backfillRow`: fetch → `endDateFor`; no end and no check → `'blank'`; check → `'before_start'`, and when not dry call `flag(sb, booking_id, [check])`; dry → `'would_fill'`; else RPC with `{ p_booking, p_patch: { trip_end_date: end }, p_lead: {} }`, throw on error, `'filled'` if the result contains `trip_end_date` else `'unchanged'`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: end date backfill logic`

### Task 5: Backfill admin run

**Files:**
- Create: `src/app/(app)/admin/insightly/end-dates/actions.ts`, `src/app/(app)/admin/insightly/end-dates/Runner.tsx`
- Modify: `src/app/(app)/admin/insightly/page.tsx` (show the Runner as a card on the page)

**Interfaces:**
- Consumes: Task 4's `backfillRow`, `pickOpportunity`, `EndResult`.
- Produces: `endDatesNext(cursor: string | null, dry: boolean): Promise<{ counts: Partial<Record<EndResult | 'failed' | 'no_link', number>>; cursor: string | null; error?: string }>`

- [ ] **Step 1: Implement `endDatesNext`.** `requirePerm('admin.settings')`, `serviceClient()`; select `id,insightly_id,trip_start_date,travellers(is_lead,insightly_id)` where `trip_end_date is null` and (cursor ? `id > cursor`), order `id`, limit 16. `pickOpportunity` null → `no_link`. Run `backfillRow` 4 at a time (same `inParallel` as `crosscheck/actions.ts`); a throw counts as `failed`. Return the last id as `cursor`, or `null` when fewer than 16 rows came back. When a non-dry run reaches `cursor: null`, the Runner calls nothing extra; write one `audit_events` row per non-dry batch with its counts (same shape the sweep uses).
- [ ] **Step 2: Implement `Runner.tsx`** (client): buttons "Check (dry run)" and "Fill end dates"; each loops `endDatesNext` until `cursor` is null, adding up and showing counts (filled / would fill / blank in Insightly / end before start / no Insightly link / failed). "Fill" asks for confirmation first (owner preference), and saved messages follow the page's existing toast pattern.
- [ ] **Step 3: Run** `npm test && npm run typecheck && npm run build` → PASS.
- [ ] **Step 4: Commit** `feat: admin run to fill trip end dates from Insightly`

### Task 6: Docs

**Files:**
- Modify: `specs/004-insightly-sync/spec.md` (mapping table, after Trip start date: `| Trip end date *(new)* | Return / End date (`OPPORTUNITY_FIELD_24`) | Opportunity | Not copied if before the start date; flagged |`), `HANDOFF.md` (0024 must be applied before deploy; then Admin > Insightly > end dates: dry run, then Fill)

- [ ] **Step 1:** Edit both files.
- [ ] **Step 2: Commit** `docs: trip end date mapping and rollout`

## Rollout (owner)
1. Apply `0024_trip_end_date.sql` in the Supabase SQL editor.
2. Merge / deploy.
3. Admin > Insightly: End dates dry run, review counts, then Fill.
