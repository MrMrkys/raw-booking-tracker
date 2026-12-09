# Client map on the Dashboard

Status: draft, awaiting owner approval (2026-12-09)
Builds on: `2026-12-09-booking-end-date-design.md` (adds `trip_end_date`; dashboard use was left for later, which is this).

## Why
Staff want a quick sense of where WON clients are and who is walking right now, without reading
a table of every client. The map is for seeing what's going on. Nobody is expected to act on it.
All staff use it.

## Goals
- A Dashboard tile showing WON clients per region across **all destinations**, whichever
  destination is chosen.
- Two views: **All WON** and **On route today**.
- Pick a region to see its route breakdown and its clients, each linking to its booking.

## Non-goals
- No per-client markers or street-level map. Counts are per region only.
- No pan or zoom, and no tile map service.
- No change to the other Dashboard tiles, which still follow the chosen destination.

## Anti-goals (would count as a failure even if it works)
- A count that doesn't match the bookings it opens.
- A map you can only use with a mouse hover (touch, keyboard and screen readers must work).
- New runtime dependencies or calls to an outside map service.

## Constraints
- Next.js 16 (read `node_modules/next/dist/docs/` before writing code), React 19 server components, Tailwind 4,
  the existing tile styles (`tile`, `tile-title`, `TileIcon`) and the colour variables (`--c1`… `--accent`).
- Booking reads are allowed to anyone with `bookings.read`, with no split by destination
  (`0002_rls.sql`), so every staff member can open every client counted.
- `trip_end_date` (migration 0024) can be empty.

## Approaches
- **Built-in SVG map (chosen by the owner).** A simplified world outline with seven fixed circle
  positions and a Europe inset, drawn by the server. No package, no API key, fast, works without JavaScript.
- **Zoomable tile map (Leaflet / MapLibre).** Rejected: a new package, an outside tile service
  (maybe a key, and a request on every view), browser-only rendering, all for seven circles.
- **Shading whole countries by count.** Rejected: raw totals on country fills mislead (big
  countries look busy), and regions don't line up with countries (Camino covers Spain, Portugal, France).

## Decisions
**Owner's decisions**
- Only WON bookings (`status = 'won'`).
- Grouped by region, never by individual client on the map.
- Count travellers: `pax_count`, else the number of travellers. Booking count shown smaller.
- Built-in SVG map.

**My calls (owner didn't object; flag if wrong)**
- **Region = the booking's `destination`** (taken from its route by the trigger in 0022). The 7
  destinations in `src/lib/destination.ts` are the 7 regions.
- **All WON** = WON trips not yet finished: `coalesce(trip_end_date, trip_start_date) >= today`.
- **On route today** = WON and `trip_start_date <= today <= trip_end_date` (both ends included).
  A booking whose end date is missing or before its start date counts as having no end date.
- **Today** = `todayISO()` (Sydney date), same as the rest of the Dashboard.
- **Placement:** full-width tile at the top of the Dashboard, titled "Where our clients are", with an
  "All destinations" label so nobody reads it as the chosen destination only.
- A booking with no `pax_count` and no travellers counts as **1** client, so it doesn't disappear.

## Design

### Layout
```
┌ Where our clients are · All destinations ─────── [ All WON | On route today ] ┐
│ ┌──────── world map + Europe inset ─────────┐  ┌ Regions ─────────────────┐ │
│ │      ●UK 12   ●ALPS 9                      │  │ Camino        48   ▸     │ │
│ │  ●Camino 48  ●Italy 6           ●Japan 3   │  │ Australia     20         │ │
│ │                          ●AU 20  ●NZ 7     │  │ United Kingdom 12        │ │
│ └────────────────────────────────────────────┘  │ … all 7, zeros included  │ │
│                                                 │ Total        105         │ │
│                                                 └──────────────────────────┘ │
│ Camino · 48 clients on 19 bookings   Francés 30 · Portugués 18                       │
│ Lead client │ Route │ Start – End │ Clients │ Day 4 of 12                   │
└──────────────────────────────────────────────────────────────────────────────┘
```
On narrow screens the region table stacks under the map.

### Map
- Circle area grows with the client count, with the number printed inside. Zero-count regions get no circle.
- The European regions (Camino, United Kingdom, ALPS, Italy) sit in a Europe inset so they don't overlap.
  Australia, New Zealand and Japan sit on the world map.
- Each circle is a link (keyboard focusable) with an accessible name such as
  "Camino: 48 clients on 19 bookings". Hover and focus show the same text as a tooltip.
- Meaning never relies on colour alone: every circle is labelled, and the selected one gets a ring as well as a fill change.

### Region table
All 7 regions, zeros included, with clients and bookings, plus a total. Rows are links that select
the region. The table is also what screen-reader and keyboard users rely on.

### Selected region panel
Shown only when a region is selected:
- A summary line ("Camino · 48 clients on 19 bookings") and a client count per route.
- No link out to the Bookings list (owner's decision): that list can't filter on end date, so its
  counts wouldn't match. The panel's own rows are the matching list.
- One row per booking: lead client (`leadName`) linking to the booking, route, start–end dates,
  clients, and in the On route view "Day N of M".
- **Clear** returns to all regions.

### State
The view and the selected region live in the page address: `?map=won|onroute&region=<id>`. The map,
the region table and the panel all read the same values on the server, so they always agree, links
can be shared, and the back button works. Unknown values fall back to `won` and no region. It sits
next to the existing `?range=`.

### Data
One fetch of bookings across all destinations (`fetchBookings(sb)` without a destination). The
builder decides whether the existing per-destination tiles reuse that list (filter by `dest` in code)
or keep their own fetch. Counting is a pure function, so it can be unit tested.

## Edge cases
| Case | Behaviour |
|---|---|
| WON, no end date | Counted in All WON until its start date passes (the rule above), never in On route. Old WON trips with no end date therefore don't inflate the map. *(My call.)* |
| End date before start date | Treated as no end date. *(My call: keeps it off the Data to fix tile, which has no matching list filter.)* |
| Note under the map | "N WON trips have started but have no usable end date. The map may be missing them." Counts WON bookings across all destinations with `trip_start_date <= today` whose end date is missing or before the start date and whose start date is within the last 60 days (older ones have surely finished). Links to Admin → Insightly → End dates for users with access. *(My call.)* |
| Region with 0 | No circle; table row shows 0. |
| No pax and no travellers | Counted as 1 client. |
| Booking with no region | Can't happen (route and destination are both required). |
| Start or end is today | Counted as on route. |

## Verification
- Unit tests for the counting function: WON only, finished trips left out of All WON, both ends
  of On route included, missing end date, 1-client fallback, all 7 regions present.
- Typecheck, full test suite, build.
- Run locally: switch views, select a region by clicking, by keyboard and from the table, check that
  Clear works, check a phone-width layout and dark mode.

## Left to the builder
- The world outline: a simplified public-domain source (e.g. Natural Earth), checked into the repo as
  a static SVG path, kept small.
- Exact circle positions, size scale and inset framing.
- The tooltip mechanism (native `title` or a small focus/hover popover), as long as it works with keyboard focus.
- Whether the panel's per-route counts show as chips or as a line of text.
