# Destination views: every destination works like Camino

Status: draft v2, awaiting owner approval (2026-12-08)

## Why
Only Camino works in the app. Insightly opportunities for every other walk are skipped
("No route is set up for trip code …"): 59 trip codes, ~216 opportunities, none with a booking.
Bookings, Client issues, Bulletin and Tasks all show "coming soon" outside Camino.
Staff need every destination to work the way Camino does.

## Goals
- Bookings, Client issues, Bulletin and Tasks work for United Kingdom, Australia, New Zealand,
  ALPS, Italy and Japan exactly as they do for Camino, from one shared implementation.
- Camino behaves exactly as it does now.
- Italy and Japan appear on the Destinations picker.
- The Insightly intake files each booking under the right destination from its trip code.
- New trip codes (the Swiss, French and Austrian ones still to come) are added in Admin → Routes,
  with no code change or deploy.
- The opportunities skipped so far get their bookings.

## Non-goals
- No per-walk route names invented beyond those below; admins rename or split routes in Admin → Routes.
- The old `/bookings/new/camino` page is left as it is.

## Mapping (owner decisions, 2026-12-08)
Every code follows these rules, no exceptions. Matching uses the existing longest-prefix rule
(`src/lib/routes.ts`), so FRC (Le Puy) stays Camino even if a broader French prefix is added to ALPS.

| Prefix | Destination | Route (new unless noted) |
|---|---|---|
| UK | United Kingdom | United Kingdom |
| AU | Australia | Australia |
| NZ | New Zealand | New Zealand |
| IT (ITV, ITP …) | Italy | Italy |
| ITD | ALPS | Dolomites |
| NOS | ALPS | St Olavs Way |
| NOL | ALPS | NOL (name to be confirmed; rename in Admin → Routes) |
| SLO | ALPS | Slovenia |
| Swiss / French / Austrian | ALPS | added by staff in Admin → Routes as codes arrive |
| JP | Japan (new) | Japan |
| POM | Camino | Madeira Island (Portugal) |
| ESC, ESN, ESI, ESP, POC, FRC | Camino | existing, unchanged |

## Approach (chosen)
The destination lives on the route. Each booking takes its route's destination, and each client
issue takes its booking's destination (that trigger already exists, migration 0009). The pages stay
single implementations that filter by the chosen destination; they already do, behind a
`dest !== 'camino'` early return that this change removes.

Alternatives considered:
- Work out the destination from the trip code in app code. Rejected: this repeats the route-prefix
  table and misses bookings entered by hand.
- One copy of each page per destination. Rejected: it duplicates code and you asked for one shared version.

## Design
1. **Migration `0022_route_destinations.sql`**
   - Widen the destination check on bookings, tasks, bulletins and complaints to add `it` and `jp`.
   - Add `routes.destination text not null default 'camino'` with the same check.
   - Insert the new routes from the table above.
   - Add a trigger on bookings (on insert, or when route_id changes) that sets `destination` from the
     route. The intake, new bookings and route edits then all stay correct without the app copying it.
2. **`src/lib/destination.ts`:** add Italy (`it`) and Japan (`jp`). Every destination is open, so
   remove the `live` flag and `DestinationComingSoon`. Add an "all routes" label per destination
   (Camino keeps "All Camino routes").
3. **Destinations page:** add an icon and a description line for Italy and Japan.
4. **Bookings, Client issues, Bulletin and Tasks pages:** remove the Camino-only early return.
5. **Bulletin:** the Route suggestions come from the current destination's routes plus its
   "all routes" label, replacing the hard-coded Camino list (`ROUTE_LABELS`). The default route label
   and the title example follow the destination.
   This is a small Camino change: the suggestion list adds Inglés and Madeira, and loses
   "Camino Portugués Coastal", which isn't a route in the database. The field is still free text.
6. **Booking lookup (VT reference field):** the API returns the destination's name, so the client
   component's duplicate name list (which lacks Italy and Japan) goes.
7. **New/edit booking:** the route dropdown shows only the current destination's routes.
8. **Admin → Routes:** show and edit each route's destination. This is where new codes get added.
9. **Replay:** send the still-missing skipped opportunity IDs through `/api/insightly?dry=1` and show
   the owner the results. Run it for real only after the owner says yes.

## Adding a new trip code later (e.g. Swiss, French, Austrian)
Admin → Routes → add a route (for example "Switzerland"), enter its prefix or several comma-separated
prefixes (for example `CHB, CHE`), and pick ALPS as the destination. The next Insightly opportunity
with that code becomes an ALPS booking. To pull in earlier skipped ones, rerun the replay.

## Verification
- Unit test: `matchRoute` maps every prefix in the table (ITD wins over IT, FRC stays Le Puy, SLO/NOL go to ALPS).
- DB tests: a booking on the UK route stores `uk`; changing its route moves it; an issue on it stores `uk`.
- Typecheck, the full test suite and a build.
- Run the app locally: for Camino, a UK destination and ALPS, open Bookings, Client issues, Bulletin
  and Tasks, and create a task, a bulletin and an issue.

## Rollout
Run the migration on the local Supabase first. The production migration and the live replay each
need the owner's go-ahead.
