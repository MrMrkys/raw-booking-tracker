# Client Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A full-width Dashboard tile showing WON clients per region across all destinations, with All WON / On route today views and a selected-region panel.

**Architecture:** Pure counting functions in `src/lib/client-map.ts` (unit tested). A server component `ClientMap` draws a static SVG world map with a Europe inset, the region table and the panel. All state is in the URL (`?map=&region=`), so there is no client JavaScript. The Dashboard fetches bookings once for all destinations and filters them by the chosen destination for its other tiles.

**Tech Stack:** Next.js 16 App Router (server components), React 19, TypeScript, Tailwind 4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-client-map-design.md`

## Global Constraints

- Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code (AGENTS.md).
- No new runtime dependencies and no outside map service. The world outline is a static SVG path checked into the repo.
- Only `status === 'won'` bookings. Regions = the 7 entries of `DESTINATIONS` (`src/lib/destination.ts`), in that order.
- Clients per booking = `pax_count`, else the number of travellers, else 1.
- All WON: `coalesce(trip_end_date, trip_start_date) >= today`. On route: `trip_start_date <= today <= trip_end_date`. An end date that is missing or before the start counts as missing (`tripDays(start, end) === null`).
- Today = `todayISO()` (Sydney).
- URL: `?map=won|onroute&region=<DestinationId>`. Unknown values fall back to `won` and no region. Keep `range` when building map links.
- Tile title "Where our clients are", label "All destinations". No link out to the Bookings list.
- Missing-end note: "N WON trips have started but have no usable end date. The map may be missing them." Links to `/admin/insightly?view=end-dates` only for users with `admin.settings`.
- Work on branch `feat/client-map`, cut from `feat/booking-end-date` (needs `trip_end_date`). No push or deploy without the owner.

## Review Focus

1. A booking whose `destination` isn't one of the 7 (legacy value) → left out silently, no crash (Task 1 `ignores unknown destinations`).
2. `pax_count` is 0 but travellers exist → travellers counted; 0 and no travellers → 1 (Task 1 `clientsOf falls back`).
3. A hand-edited URL `?map=x&region=zz` → All WON, no region (Task 1 `parseMapParams falls back`).
4. A selected region with no clients in this view → the panel says "No clients in <region> for this view." instead of an empty table (Task 2 Step 4).
5. A big region (hundreds of WON Camino bookings) → panel rows sorted by start date, inside a scroll area capped at about 24rem high, so the Dashboard doesn't become a long page (Task 2 Step 4).

---

### Task 1: Counting logic

**Files:**
- Create: `src/lib/client-map.ts`
- Test: `tests/logic.test.ts` (add a `describe('client map')` block)

**Interfaces:**
- Consumes: `DESTINATIONS`, `DestinationId`, `isDestination` (`src/lib/destination.ts`); `tripDays`, `daysBetween` (`src/lib/dates.ts`); `Booking` (`src/lib/types.ts`).
- Produces:
  - `type MapView = 'won' | 'onroute'`
  - `parseMapParams(map?: string, region?: string): { view: MapView; region: DestinationId | null }`
  - `clientsOf(b: Pick<Booking, 'pax_count' | 'travellers'>): number`
  - `mapBookings(bookings: Booking[], view: MapView, today: string): Booking[]`: WON, known destination, matches the view, sorted by `trip_start_date`.
  - `type RegionCount = { id: DestinationId; name: string; clients: number; bookings: number }`
  - `regionCounts(rows: Booking[]): RegionCount[]`: always 7 entries in `DESTINATIONS` order, zeros included.
  - `missingEndCount(bookings: Booking[], today: string): number`: WON, known destination, `trip_start_date <= today`, `daysBetween(trip_start_date, today) <= 60`, no usable end.
  - `tripDay(b: Booking, today: string): { day: number; of: number } | null`: `day = daysBetween(start, today) + 1`, `of = tripDays(start, end)`; null without a usable end.

- [ ] **Step 1: Write the failing tests**

Import `{ clientsOf, mapBookings, missingEndCount, parseMapParams, regionCounts, tripDay } from '@/lib/client-map'` and `type { Booking, Traveller } from '@/lib/types'`. Add a small builder at the top of the block: `const bk = (o: Partial<Booking>) => ({ status: 'won', destination: 'camino', trip_start_date: '2026-12-01', trip_end_date: '2026-12-12', pax_count: 2, travellers: [], route_id: 'r1', ...o }) as Booking`, with `const T = '2026-12-09'`.

```ts
it('only WON bookings are counted', () => {
  expect(mapBookings([bk({}), bk({ status: 'open' })], 'won', T)).toHaveLength(1)
})
it('All WON leaves out finished trips and keeps future ones', () => {
  const rows = mapBookings([bk({ trip_end_date: '2026-12-08' }), bk({ trip_start_date: '2027-03-01', trip_end_date: '2027-03-10' })], 'won', T)
  expect(rows.map((b) => b.trip_start_date)).toEqual(['2027-03-01'])
})
it('All WON keeps a no-end trip until its start passes', () => {
  expect(mapBookings([bk({ trip_start_date: T, trip_end_date: null })], 'won', T)).toHaveLength(1)
  expect(mapBookings([bk({ trip_start_date: '2026-12-08', trip_end_date: null })], 'won', T)).toHaveLength(0)
})
it('On route includes both ends and drops missing or bad end dates', () => {
  const rows = [bk({ trip_start_date: T, trip_end_date: '2026-12-20' }), bk({ trip_start_date: '2026-12-01', trip_end_date: T }),
    bk({ trip_end_date: null }), bk({ trip_end_date: '2026-11-30' }), bk({ trip_start_date: '2026-12-10', trip_end_date: '2026-12-20' })]
  expect(mapBookings(rows, 'onroute', T)).toHaveLength(2)
})
it('clientsOf falls back', () => {
  expect(clientsOf({ pax_count: 3, travellers: [] })).toBe(3)
  expect(clientsOf({ pax_count: 0, travellers: [{} as Traveller, {} as Traveller] })).toBe(2)
  expect(clientsOf({ pax_count: null, travellers: [] })).toBe(1)
})
it('regionCounts lists all 7 regions with zeros', () => {
  const c = regionCounts([bk({}), bk({ destination: 'jp', pax_count: 4 })])
  expect(c.map((r) => r.id)).toEqual(['camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp'])
  expect(c[0]).toMatchObject({ clients: 2, bookings: 1 })
  expect(c[6]).toMatchObject({ clients: 4, bookings: 1 })
  expect(c[1]).toMatchObject({ clients: 0, bookings: 0 })
})
it('ignores unknown destinations', () => {
  expect(mapBookings([bk({ destination: 'mars' })], 'won', T)).toHaveLength(0)
})
it('parseMapParams falls back', () => {
  expect(parseMapParams('onroute', 'uk')).toEqual({ view: 'onroute', region: 'uk' })
  expect(parseMapParams('x', 'zz')).toEqual({ view: 'won', region: null })
  expect(parseMapParams(undefined, undefined)).toEqual({ view: 'won', region: null })
})
it('missingEndCount counts started WON trips from the last 60 days with no usable end', () => {
  const rows = [bk({ trip_end_date: null }), bk({ trip_end_date: '2026-11-01' }), bk({ trip_start_date: '2026-09-01', trip_end_date: null }),
    bk({ trip_start_date: '2027-01-01', trip_end_date: null }), bk({ status: 'open', trip_end_date: null })]
  expect(missingEndCount(rows, T)).toBe(2)
})
it('tripDay counts from 1', () => {
  expect(tripDay(bk({}), T)).toEqual({ day: 9, of: 12 })
  expect(tripDay(bk({ trip_end_date: null }), T)).toBeNull()
})
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `npx vitest run tests/logic.test.ts -t "client map"`
Expected: FAIL, cannot resolve `@/lib/client-map`.

- [ ] **Step 3: Implement the functions listed in Interfaces in `src/lib/client-map.ts`**

`clientsOf` is `b.pax_count || b.travellers.length || 1`. A usable end is `tripDays(b.trip_start_date, b.trip_end_date) !== null`; use that one check everywhere.

- [ ] **Step 4: Run the tests to make sure they pass**

Run: `npx vitest run tests/logic.test.ts -t "client map"` → all PASS. Then `npm run typecheck` → no errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/client-map.ts tests/logic.test.ts
git commit -m "feat: client map counting by region"
```

---

### Task 2: Map tile on the Dashboard

**Files:**
- Create: `src/lib/world-map.ts` (outline path and region positions)
- Create: `src/components/ClientMap.tsx` (server component)
- Modify: `src/app/(app)/dashboard/page.tsx` (search params, one all-destination fetch, render the tile)

**Interfaces:**
- Consumes: everything Task 1 produces; `leadName`, `fmtDate` (`src/lib/format.ts`); `TileIcon` pattern and `tile` / `tile-title` / `chip` / `chip-accent` classes from the Dashboard.
- Produces:
  - `WORLD_PATH: string`, `EUROPE_PATH: string`, `WORLD_VIEWBOX: string`, `EUROPE_VIEWBOX: string`
  - `REGION_POINTS: Record<DestinationId, { x: number; y: number; inset: boolean }>`: `inset: true` for `camino`, `uk`, `alps`, `it` (coordinates in the Europe inset's viewBox); false for `au`, `nz`, `jp`.
  - `ClientMap(props: { bookings: Booking[]; routes: { id: string; name: string }[]; today: string; view: MapView; region: DestinationId | null; range?: string; canFixEndDates: boolean })`

- [ ] **Step 1: Add the outline and positions in `src/lib/world-map.ts`**

Make the outline from a public-domain source (Natural Earth 1:110m land), simplified to one path per frame. Use a one-off conversion; don't add packages to `package.json`. Keep the file under about 60 KB, with a comment naming the source and its licence. The Europe inset frames roughly 12°W–25°E and 35°N–60°N.

- [ ] **Step 2: Wire the Dashboard**

In `page.tsx`: read `map` and `region` from `searchParams` alongside `range` and pass them through `parseMapParams`. Replace `fetchBookings(sb, dest)` with `fetchBookings(sb)` held as `allBookings`, and set `const bookings = allBookings.filter((b) => b.destination === dest)`, so every existing tile keeps the same input. Render `<ClientMap … canFixEndDates={perms.has('admin.settings')} />` between the heading row and `<DestinationBar>`, so it sits outside the destination's scope.

- [ ] **Step 3: Build the map, toggle and region table in `ClientMap.tsx`**

- Header: title, "All destinations" label, and two `chip` links "All WON" / "On route today" (the current one gets `chip-accent` and `aria-current="true"`). Links keep `range` and `region`.
- Map: the world SVG with the Europe inset in one corner, framed. One circle per region with clients > 0. Circle radius is proportional to `Math.sqrt(clients)` (area tracks count), with the count printed inside. Each circle is wrapped in `<a href>` that selects the region (or clears it when it's already selected). It has `aria-label` and `<title>` set to "<Region>: N clients on M bookings". The selected circle gets a stroke ring. The `<svg>` has `role="img"` plus an `aria-label` summary.
- Region table: 7 rows from `regionCounts`, with region name (a link that selects the region), clients, bookings, and a total row. The selected row has `aria-current="true"` and highlighted styling. On `lg` the table sits beside the map; below that, it stacks under the map.
- Note: when `missingEndCount > 0`, show the exact note text from Global Constraints. It's a link only when `canFixEndDates` is true.

- [ ] **Step 4: Build the selected-region panel**

Shown only when `region` is set. It contains:
- A summary line: "<Region> · N clients on M bookings".
- Per-route client counts, as one line of text: "Francés 30 · Portugués 18".
- A "Clear" link.
- A table sorted by start date, inside a scroll area about 24rem high. Columns: lead client (`leadName`, linking to `/bookings/<id>`), route, start–end (`fmtDate`), clients, and in the `onroute` view "Day N of M" from `tripDay`.
- If the region has no rows in this view: "No clients in <Region> for this view."

- [ ] **Step 5: Verify**

Run `npm run typecheck`, `npm test` and `npm run build`. All three must pass. Then start the app with `preview_start` (the `.claude/launch.json` entry) and open `/dashboard` to check:
- Switching between the two views changes the counts.
- Selecting a region works by clicking a circle, by Tab + Enter on a circle, and from a table row. Clicking the selected one again clears it, and the back button restores the earlier state.
- Other tiles still follow the destination picker.
- Phone width (375px) stacks the region table under the map.
- Dark mode is readable.

Take a screenshot of each view as proof.

- [ ] **Step 6: Commit**

```bash
git add src/lib/world-map.ts src/components/ClientMap.tsx "src/app/(app)/dashboard/page.tsx"
git commit -m "feat: client map tile on the dashboard"
```
