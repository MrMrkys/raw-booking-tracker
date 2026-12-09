# Dashboard: All destinations view, menu above the tiles, and tile clean-up

Status: draft, awaiting owner approval (2026-12-09)
Builds on: `2026-12-09-client-map-design.md` (the map stays all-destinations and stays at the top),
and the dashboard critique of 2026-12-09 (`.impeccable/critique/2026-12-09T10-55-05Z__src-app-app-dashboard-page-tsx.md`).

## Why
Today the dashboard tiles show one destination at a time. The owner wants to see every destination
at once on the dashboard. The critique also found three problems worth fixing in the same change:
- The destination menu sits far from the tiles it controls, and its label hides that the setting is app-wide.
- Some tiles repeat each other, and others sit empty.
- Two numbers mislead: the "Awaiting payment" dollar figure, and the "Data to fix" links.

## Goals
1. An **All destinations** view of the dashboard tiles, chosen on the dashboard only.
2. The destination control sits **directly above the tiles** and reads the same as on every other page.
3. Fewer, clearer tiles: no duplicate numbers, and empty tiles collapse.
4. Numbers that mean what they say, and every count opens a list with the same count.

## Non-goals
- No "All" option on Tasks, Client issues, Bulletin or booking creation. Their working destination is unchanged.
- No new payment-amount data. The app stores only the dates a deposit or full payment arrived.
- No change to the client map (position, search, select) beyond what is listed here.
- No Reports page. Sales figures stay on the dashboard in a smaller form.

## Anti-goals (a failure even if it works)
- Choosing "All destinations" on the dashboard changes the working destination that other pages,
  or anything that creates a record, use.
- A dashboard count that opens a list with a different count.
- A chart where two series share a colour.

## Constraints
- Next.js 16 (read `node_modules/next/dist/docs/` before writing code), React 19 server components,
  Tailwind 4, the existing tile styles and colour variables. No new dependencies.
- The working destination is the `dest` cookie, set by `GET /destination?to=…&back=…`.
  `getDestination()` and `requireDestination()` read it, and so does creating tasks and bulletins.
- Bookings list filtering runs in memory in `filterBookings` (`src/lib/list.ts`). Its URL params are `ListParams`.
- `paymentState(b)` returns `awaiting_deposit`, `deposit_paid` or `paid_in_full`. The list already accepts
  `payment=awaiting_deposit` and `payment=deposit_paid`.

## Approaches considered
- **A. Dashboard-only All view (the owner's pick).** A dashboard view setting in the URL, not the cookie.
  - Tiles add up all destinations, and charts group by destination.
  - The Bookings list gains a read-only All view so tile links still match.
  - Medium effort. There are two controls: the working destination and the view scope.
- B. "All" as an app-wide working destination. Most consistent, but it touches four list pages and every
  create form, and it risks records being created against the wrong destination.
- C. One "By destination" summary tile, with the other tiles staying single-destination. Smallest, but it
  doesn't show all the tiles at once.

## Design (as decided)

### Scope control above the tiles
- Remove the "Dashboard tiles show" menu from under the title. The header goes back to the title and the
  last-sync line.
- Directly above the tiles, add one bar in the shared `DestinationBar` style (glass pill, compass icon):
  - On the left: `Working on Camino Route · Change destination`.
  - On the right: a two-option control, **This destination | All destinations**, using the existing
    `seg` / `seg-item` styles as links with `aria-current`.
- `Change destination` keeps today's behaviour: the small menu of 7 destinations, which sets the cookie and
  returns to `/dashboard` (keep the current `<details>` list). Changes:
  - a 44px tap target on phones;
  - the list kept inside the viewport (anchored right on narrow screens);
  - the label "Working on".
- **All destinations** is the URL param `scope=all` on `/dashboard`. It does not touch the cookie.
  The map's links, the map search form and the months toggle carry it, as they carry `range` and `q` today.
- In the All view the bar reads `All destinations · Working on Camino Route`, so it's clear the working
  destination hasn't changed.

### What the tiles count in the All view
- Bookings: all destinations. The dashboard already fetches every booking for the map.
- Tasks and client issues: drop the `.eq('destination', dest)` filter.
- Routes: all routes, with the destination shown where it's needed to tell routes apart.
- Departures by month and the sales figures group **by destination** (7 series) instead of by route.
  Add a 7th series colour so no two destinations share one.

### Tile links in the All view
- Bookings links add `dest=all`. The Bookings list accepts `dest=all` as a **read-only** view. It:
  - fetches every destination;
  - shows "All destinations" in its destination pill;
  - hides "New booking" and bulk actions;
  - keeps the destination pill's link for changing destination.

  Without `dest=all` it behaves exactly as it does today.
- Open client issues and Overdue tasks: in the All view the number is shown but isn't a link. Its sub-line
  reads "Across all destinations. Pick a destination to see the list." Their pages stay single-destination.

### Tile clean-up (both views)
- **At a glance** keeps four numbers: Departing in 30 days, **Payments due**, Open client issues and Overdue tasks.
  The "Needs attention" number goes, because the Needs attention tile below already shows it.
- **Payments due** replaces "Awaiting payment".
  - The number is **upcoming** trips (not yet started) not paid in full. Trips that have already departed
    aren't counted (owner's decision, 2026-12-09).
  - The headline links to `view=all&from=<today>&payment=…`-style lists: the number opens
    `view=awaiting&from=<today>`, and the sub-line parts add `payment=awaiting_deposit` or `payment=deposit_paid`
    with `view=all&from=<today>`, so every count matches its list.
  - The sub-line is "N deposits due · M balances due". Each part links to `payment=awaiting_deposit` or
    `payment=deposit_paid`.
  - The dollar figure goes. It was booking value, not money owed.
- **Needs attention** leads the tiles, full width on large screens.
  - An empty group collapses to one line.
  - The header "See all" link goes when only one group has rows.
- **Next departures** shows trips starting in the next 30 days only. If there are none, it shows one line:
  "Nothing departs in the next 30 days. Next trip: <date>."
- **Suppliers, next 60 days:** with no trips it shows one line, "No trips in the next 60 days.", instead of empty bars.
- **Data to fix:** every row links to a list with the same count, through a new `fix` list param:
  - `fix=review` (needs_review)
  - `fix=noops` (no Ops owner)
  - `fix=pax` (paxWarning)

  "Add VT reference" stays here and leaves Outstanding by type.
- **Sales by route** goes as a tile.
  - Its total and "N booked this month" move into the Departures by month header.
  - Per-route value and margin go into that chart's legend as text (value · bookings).

## Calls made during review (proposed, not yet confirmed by the owner)
- **Read-only `dest` param, generalised.** The Bookings list accepts `dest=all` and also `dest=<destination id>`,
  both read-only and neither touching the cookie. This lets per-destination legend entries in the All view link to
  a list with the same count. Every link inside the list carries `dest`: view tabs, month and year links, the
  filter form and Clear, pagination, and "Show all bookings". The booking detail page is unchanged: it isn't
  destination-scoped today.
- **Sales figures follow the forward book, not the chart window.** The header total, "N booked this month" and
  each legend entry's value and bookings count Open and WON trips that haven't started, whatever their date, as
  Sales by route does today. The total doesn't change with the 6/12-month toggle. Legend links are
  `view=all&from=<today>` plus `route=` (or `dest=` in the All view), so their counts match.
- **More series than colours.** Add `--c7` and `--c8`. The 8 largest series by bookings get colours. Any beyond
  that are grouped as "Other routes" in a neutral colour, shown as text and not linked, because no list filter
  matches "every route except these".
- **All view isn't remembered.** It lives in the URL, so coming back to the dashboard from the nav shows This destination.

## Left to the builder
- Exact copy for the bar on phones. It may wrap to two lines, with the two-option control going full width.
- Where the 7th series colour comes from: a new `--c7` in globals.css, with light and dark values checked for contrast.
- Whether `fix` reuses `filterBookings` directly (preferred) or adds a view key.
- Tests:
  - `filterBookings` for each `fix=` value and for all-destination input;
  - a dashboard check that each tile count equals the length of the list its link opens, in both views.
