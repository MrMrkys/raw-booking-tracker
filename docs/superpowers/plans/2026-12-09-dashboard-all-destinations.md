# Dashboard All Destinations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A dashboard-only "All destinations" view. The destination control sits directly above the tiles, and the tiles are cleaned up so every count opens a list with the same count.

**Architecture:** Server components only. Pure helpers in `src/lib/dashboard.ts` and `src/lib/list.ts` hold the logic and carry the tests. The dashboard computes every linked count by calling `filterBookings` with the same params its link carries, so counts and lists can't drift apart. Scope travels as URL params (`scope=all` on the dashboard, `dest=` on the Bookings list) and never touches the `dest` cookie.

**Tech Stack:** Next.js 16 (read `node_modules/next/dist/docs/` before writing code), React 19 server components, Tailwind 4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-dashboard-all-destinations-design.md`

## Global Constraints
- No new dependencies. Use the existing tile styles (`tile`, `tile-title`, `TileIcon`), `seg`/`seg-item`, `chip`, `glass` and the colour variables.
- The `dest` cookie changes only through `GET /destination?to=…&back=…`. `scope=all` and `dest=` must never set it.
- Every dashboard number that is a link opens a list whose row count equals that number.
- No two chart series share a colour. There are 8 series colours `--c1`…`--c8`; beyond 8, an "Other routes" group is shown as unlinked text.
- Payments due counts upcoming trips only (not yet started).
- Tap targets are 44px or more on phones, and no control overflows the viewport at 375px wide.

## Review Focus
1. `scope=` or `dest=` with junk values (`scope=ALL`, `dest=xx`) fall back to today's behaviour: one destination, the cookie. Tests in Task 2 and Task 4.
2. On the read-only `dest=` list, every link (tabs, months, year arrows, filter form, Clear, pagination, "Show all bookings", departed-trips links) keeps `dest`. Checked by grep in Task 2 Step 6.
3. In the All view the list's route filter offers all routes, labelled with their destination, because route names repeat across destinations. Task 2 Step 5.
4. A destination or route with zero bookings in the All view must not produce an empty linked bar or legend item. Task 6 test.
5. A scope switch keeps the map's state (`map`, `region`, `q`) and `range`, and the map's links and form keep `scope`. Task 5 test of `dashHref`.

---

### Task 1: `fix` filter for Data to fix

**Files:**
- Modify: `src/lib/list.ts` (`ListParams`, `filterBookings`)
- Modify: `src/app/(app)/bookings/page.tsx` (`filterCount` keys)
- Test: `tests/logic.test.ts` (inside `describe('list filters (FR-070..FR-072)')`)

**Interfaces:**
- Produces: `ListParams.fix?: string`.
  - `review` keeps bookings where `b.needs_review` is set.
  - `noops` keeps bookings with no `b.ops_owner_id`.
  - `pax` keeps bookings where `paxWarning(b) !== null`.
  - Any other value filters nothing.

- [ ] **Step 1: Write the failing test**
```ts
it('fix filters match the Data to fix rows', () => {
  const r = base({ id: 'r', needs_review: true, ops_owner_id: 'o' })
  const n = base({ id: 'n', ops_owner_id: null })
  const p = base({ id: 'p', ops_owner_id: 'o', pax_count: 3 }) // base has 1 traveller
  const ids = (fix: string) => filterBookings([r, n, p], { view: 'all', fix }, ctx).map((x) => x.id).sort()
  expect(ids('review')).toEqual(['r'])
  expect(ids('noops')).toEqual(['n'])
  expect(ids('pax')).toEqual(['p'])
  expect(ids('junk')).toEqual(['n', 'p', 'r'])
})
```
- [ ] **Step 2:** Run `npx vitest run tests/logic.test.ts -t "fix filters"`. Expect FAIL.
- [ ] **Step 3:** Add `fix` to `ListParams`, then add one check per value in `filterBookings` next to the `payment` check.
- [ ] **Step 4:** Run `npx vitest run tests/logic.test.ts`. Expect all to pass.
- [ ] **Step 5:** Add `'fix'` to the list page's `filterCount` keys, so a fix link shows "1 filter on" and Clear removes it. Commit with the message `feat(list): fix filter for Data to fix rows`.

### Task 2: Read-only `dest` on the Bookings list

**Files:**
- Modify: `src/lib/destination.ts`
- Modify: `src/app/(app)/bookings/page.tsx`
- Test: `tests/logic.test.ts`

**Interfaces:**
- Produces: `parseListDest(v: string | undefined): DestinationId | 'all' | null` in `src/lib/destination.ts`. `null` means "use the cookie".
- Produces: the Bookings list URL param `dest`, with the values `all` or a destination id.

- [ ] **Step 1: Write the failing test**
```ts
describe('parseListDest', () => {
  it.each([['all', 'all'], ['it', 'it'], ['ALL', null], ['xx', null], [undefined, null]])('%s', (v, want) =>
    expect(parseListDest(v as string | undefined)).toBe(want))
})
```
- [ ] **Step 2:** Run `npx vitest run tests/logic.test.ts -t parseListDest`. Expect FAIL.
- [ ] **Step 3:** Implement `parseListDest` using `isDestination`.
- [ ] **Step 4:** Run it again. Expect PASS.
- [ ] **Step 5: Wire up the list page,** with `const view = parseListDest(sp.dest)`:
  - **Data:** call `fetchBookings(sb, view === 'all' ? undefined : view ?? dest)`. Keep `requireDestination('/bookings')`, so first-time users still pick a destination.
  - **When `view` is set (read-only):** hide `newButton` and `BulkBar`. The destination pill reads "All destinations" or that destination's name, followed by a muted "(view only)". It still links to `/destinations?back=/bookings`.
  - **Route filter options:** when `view === 'all'`, offer every route as `"<route> · <destination name>"`. Otherwise filter by `view ?? dest`.
  - **Carry `dest`:**
    - Add `dest: sp.dest` to the `ListToolbar` `hidden` map.
    - Add a local `keep(href: string): string` that appends `dest=<sp.dest>` when `view` is set.
    - Use `keep` for viewHref, the month and year links, Clear, `link(page)`, "Show all bookings" and both departed-trips links.
- [ ] **Step 6: Verify.**
  - Run `npx tsc --noEmit -p .`. Expect no output.
  - Run ``grep -n 'href={`/bookings\|href="/bookings' "src/app/(app)/bookings/page.tsx"``. Every hit is wrapped in `keep(`, except the row links to `/bookings/${b.id}`.
- [ ] **Step 7:** Commit with the message `feat(list): read-only dest view on Bookings`.

### Task 3: Series colours

**Files:**
- Modify: `src/app/globals.css` (after `--c6`)
- Create: `src/lib/dashboard.ts`
- Test: `tests/logic.test.ts`

**Interfaces:**
- Produces: `SERIES: readonly string[]`, 8 entries from `var(--c1)` to `var(--c8)`.
- Produces: `assignSeries<T extends { key: string; n: number }>(items: T[]): { shown: (T & { colour: string })[]; other: { n: number; count: number } | null }`. It:
  - drops items with `n = 0`;
  - sorts the rest by `n`, largest first, and gives the first 8 a colour in that order;
  - sums the remainder into `other`, where `n` is their summed n and `count` is how many were grouped.

- [ ] **Step 1: Write the failing test**
```ts
describe('assignSeries', () => {
  it('colours the 8 largest, groups the rest, drops empties', () => {
    const items = [...Array.from({ length: 10 }, (_, i) => ({ key: `r${i}`, n: 10 - i })), { key: 'z', n: 0 }]
    const { shown, other } = assignSeries(items)
    expect(shown.map((s) => s.key)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'])
    expect(new Set(shown.map((s) => s.colour)).size).toBe(8)
    expect(other).toEqual({ n: 3, count: 2 })
  })
  it('has no other group with 8 or fewer', () => expect(assignSeries([{ key: 'a', n: 1 }]).other).toBeNull())
})
```
- [ ] **Step 2:** Run `npx vitest run tests/logic.test.ts -t assignSeries`. Expect FAIL.
- [ ] **Step 3:** In globals.css, add:
  - `--c7: light-dark(#9a3412, #fdba74);`
  - `--c8: light-dark(#be185d, #f9a8d4);`
  - `--c-other: var(--line-strong);`

  Then implement `SERIES` and `assignSeries`.
- [ ] **Step 4:** Run it again. Expect PASS.
- [ ] **Step 5:** Commit with the message `feat(dashboard): eight series colours and grouping`.

### Task 4: Dashboard scope and linked counts

**Files:**
- Modify: `src/lib/dashboard.ts`
- Modify: `src/app/(app)/dashboard/page.tsx` (data and counts; the markup changes are in Tasks 5–6)
- Test: `tests/logic.test.ts`

**Interfaces:**
- Consumes: `filterBookings` and `ListParams.fix` (Task 1).
- Produces, in `src/lib/dashboard.ts`:
  - `type Scope = 'all' | 'one'`.
  - `parseScope(v: string | undefined): Scope`. Only the exact string `'all'` gives `'all'`.
  - `listHref(params: ListParams, scope: Scope): string`. Builds `/bookings?…` from the params set, in the fixed key order `view, from, to, route, payment, checklist, fix`, then adds `dest=all` when the scope is `'all'`.
  - `linked(rows: Booking[], params: ListParams, ctx: { today: string; userId: string; leads?: Leads }, scope: Scope): { n: number; href: string }`. `n` is `filterBookings(rows, params, ctx).length`, and `href` is `listHref(params, scope)`.

- [ ] **Step 1: Write the failing test**
```ts
describe('dashboard links', () => {
  const ctx = { today: '2026-11-22', userId: 'u' }
  it('parseScope', () => { expect(parseScope('all')).toBe('all'); expect(parseScope('ALL')).toBe('one'); expect(parseScope(undefined)).toBe('one') })
  it('listHref adds dest=all only for the all scope', () => {
    expect(listHref({ view: 'all', from: '2026-11-22', fix: 'noops' }, 'one')).toBe('/bookings?view=all&from=2026-11-22&fix=noops')
    expect(listHref({ view: 'all', fix: 'noops' }, 'all')).toBe('/bookings?view=all&fix=noops&dest=all')
  })
  it('a linked count equals the list it opens', () => {
    const rows = [base({ id: 'a', ops_owner_id: null }), base({ id: 'b', ops_owner_id: 'o' })]
    const p = { view: 'all' as const, from: ctx.today, fix: 'noops' }
    expect(linked(rows, p, ctx, 'one').n).toBe(filterBookings(rows, p, ctx).length)
    expect(linked(rows, p, ctx, 'one').n).toBe(1)
  })
})
```
- [ ] **Step 2:** Run `npx vitest run tests/logic.test.ts -t "dashboard links"`. Expect FAIL.
- [ ] **Step 3: Implement the helpers and wire up the page.**
  - **Data:** read `scope` from searchParams. When it's `'all'`, bookings = `allBookings`, routes = `allRoutes`, and the tasks and complaints queries drop `.eq('destination', dest)`.
  - **Counts:** every bookings-backed count uses `linked(...)` with these params:

    | Count | Params |
    |---|---|
    | Departing in 30 days | `{ view: 'next30' }` |
    | Payments due | `{ view: 'awaiting', from: today }` |
    | Deposits due | `{ view: 'all', from: today, payment: 'awaiting_deposit' }` |
    | Balances due | `{ view: 'all', from: today, payment: 'deposit_paid' }` |
    | Needs attention | `{ view: 'attention' }` |
    | Data to fix: VT reference | `{ view: 'all', from: today, checklist: 'vt_ref' }` |
    | Data to fix: other rows | `{ view: 'all', from: today, fix: 'review' }`, `'noops'` or `'pax'` |

  - **All view, Open client issues and Overdue tasks:** keep the number, drop the link, and use the sub-line "Across all destinations. Pick a destination to see the list."
- [ ] **Step 4:** Run `npx vitest run tests/logic.test.ts` (all pass) and `npx tsc --noEmit -p .` (no output).
- [ ] **Step 5:** Commit with the message `feat(dashboard): All destinations scope with matching list links`.

### Task 5: Scope bar above the tiles

**Files:**
- Create: `src/components/DashboardScopeBar.tsx`
- Modify: `src/app/(app)/dashboard/page.tsx`
- Modify: `src/components/ClientMap.tsx`
- Modify: `src/lib/dashboard.ts`
- Test: `tests/logic.test.ts`

**Interfaces:**
- Produces: `dashHref(p: { range?: string; map?: string; region?: string; q?: string; scope?: Scope }): string`. It returns `/dashboard` plus only the params that are set, in the order `range, map, region, q, scope`, and writes `scope=all` only for `'all'`. ClientMap's links, the range chips and the scope bar all use it.
- Produces: `<DashboardScopeBar dest={DestinationId} scope={Scope} hrefs={{ one: string; all: string }} />`, a server component.
- ClientMap gains a `scope: Scope` prop. Its search form adds `<input type="hidden" name="scope" value="all">` when the scope is `'all'`.

- [ ] **Step 1: Write the failing test**
```ts
it('dashHref keeps map state and scope', () => {
  expect(dashHref({ range: '6', map: 'onroute', region: 'jp', q: 'smith', scope: 'all' })).toBe('/dashboard?range=6&map=onroute&region=jp&q=smith&scope=all')
  expect(dashHref({ scope: 'one' })).toBe('/dashboard')
})
```
- [ ] **Step 2:** Run `npx vitest run tests/logic.test.ts -t dashHref`. Expect FAIL.
- [ ] **Step 3:** Implement `dashHref`. Make ClientMap's `href()` call it (keeping its "drop q for Clear" behaviour), and rebuild the page's range chips with it.
- [ ] **Step 4: Build `DashboardScopeBar`:** one `glass` pill row in the same style as `DestinationBar`, wrapping on phones.
  - **Left side:** `Compass`, then "Working on **<name>**", then the existing `<details>` menu moved out of the page header.
    - The menu's summary text is "Change destination", with `min-h-11` on phones.
    - Its list uses `right-0 sm:left-0 sm:right-auto` and `max-w-[calc(100vw-24px)]`.
    - In the All view the left text reads "All destinations · Working on <name>".
  - **Right side:** a `seg` with two `seg-item` links, "This destination" and "All destinations", with `aria-current="page"` on the active one. It goes full width below `sm`.
- [ ] **Step 5:** In the page, remove the header menu block, so the header goes back to the title and last-sync line. Render `<DashboardScopeBar>` directly before `.bento`.
- [ ] **Step 6:** Run the test (PASS) and `npx tsc --noEmit -p .` (no output). Commit with the message `feat(dashboard): scope bar above the tiles`.

### Task 6: Tile clean-up

**Files:**
- Modify: `src/app/(app)/dashboard/page.tsx`
- Modify: `src/lib/dashboard.ts`
- Test: `tests/logic.test.ts`

**Interfaces:**
- Consumes: `linked`, `listHref`, `assignSeries` and `SERIES` (Tasks 3–4).
- Produces: `groupKeyOf(b: Booking, scope: Scope): string`. It returns `b.destination` for `'all'` and `b.route_id` otherwise.

- [ ] **Step 1: Write the failing test** (Review Focus 4)
```ts
it('series for the all scope skip empty groups', () => {
  const rows = [base({ id: 'a', destination: 'it' }), base({ id: 'b', destination: 'it' }), base({ id: 'c', destination: 'jp' })]
  const counts = ['camino', 'it', 'jp'].map((key) => ({ key, n: rows.filter((b) => groupKeyOf(b, 'all') === key).length }))
  expect(assignSeries(counts).shown.map((s) => s.key)).toEqual(['it', 'jp'])
})
```
- [ ] **Step 2:** Run `npx vitest run tests/logic.test.ts -t "skip empty"`. Expect FAIL.
- [ ] **Step 3:** Implement `groupKeyOf`, then change the tiles:
  - **At a glance:** 4 items. Remove Needs attention. "Awaiting payment" becomes **Payments due**, with the sub-line "{deposits.n} deposits due · {balances.n} balances due", each part a link. The dollar figure goes.
  - **Needs attention:** `lg:col-span-12`, first after At a glance. An empty group renders as one `text-sm text-muted` line with no group heading. The header "See all" shows only when both groups have rows.
  - **Next departures:** only `forward` trips starting within today + 30 days. When none, show "Nothing departs in the next 30 days. Next trip: {fmtDate(first forward start)}.", or "No upcoming trips." if there are none at all.
  - **Suppliers, next 60 days:** when `next60.length === 0`, show the title and "No trips in the next 60 days." only.
  - **Outstanding by type:** skip `vt_ref`.
  - **Remove the Sales by route tile.** Departures by month becomes full width:
    - **Header:** shows `money(salesTotal)` and "{bookedThisMonth} booked this month", both counting the forward book and unaffected by the 6/12 toggle.
    - **Grouping:** bars and legend use `groupKeyOf` and `assignSeries`, naming destinations in the All view and routes otherwise.
    - **Legend items:** each reads "<name> · {money(value)} · {bookings} bookings".
      - With one destination, it links to `listHref({ view: 'all', from: today, route }, scope)`.
      - In the All view it links to `/bookings?view=all&from=<today>&dest=<id>`.
    - **"Other routes":** plain text in `var(--c-other)`. Bar segments for grouped items use the same colour and aren't links.
- [ ] **Step 4: Verify.**
  - Run `npx vitest run tests/logic.test.ts`. Expect all to pass.
  - Run `npx tsc --noEmit -p .`. Expect no output.
  - Run `/Users/probe/Documents/booking-tracker/.claude/skills/impeccable/scripts/impeccable detect --json "src/app/(app)/dashboard/page.tsx" src/components/DashboardScopeBar.tsx src/components/ClientMap.tsx`. Expect `[]`, or explain each finding.
- [ ] **Step 5:** Commit with the message `feat(dashboard): tile clean-up`.

### Task 7: Ship and verify live

- [ ] **Step 1:** Push `feature/dashboard-all-destinations`, open a PR against `main` (through GitHub in the browser, since `gh` isn't installed), and merge it once the owner agrees.
- [ ] **Step 2:** Once Vercel's production deploy is READY, open `https://raw-booking-tracker.vercel.app/dashboard` at 1440x900 and at the 375x812 mobile preset, in both views (`?scope=all`). Check that:
  - the scope bar sits above the tiles and the header has no menu;
  - at 375px the open menu stays inside the viewport and its summary is 44px or taller;
  - in each view, 3 linked numbers (Payments due, a Data to fix row, a legend item) each open a list with the same count;
  - the `dest=all` list hides New booking and bulk actions, and clicking a view tab keeps `dest=all`;
  - after switching to All and back, Tasks still shows the working destination, so the cookie is untouched.
