# Destination Views Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Bookings, Client issues, Bulletin and Tasks work for every destination (adding Italy and Japan), with bookings filed by trip-code prefix.

**Architecture:** Routes carry a destination; a bookings trigger copies it from the route (complaints already copy theirs from the booking). Pages keep one implementation that filters by the chosen destination. The Camino-only early returns go away.

**Tech Stack:** Next.js (app router, server actions), Supabase Postgres, Vitest with PGlite for DB tests.

**Spec:** `docs/superpowers/specs/2026-12-08-destination-views-design.md`

## Global Constraints

- Destination ids: `camino, uk, au, nz, alps, it, jp`. Names: Camino Route, United Kingdom, Australia, New Zealand, ALPS, Italy, Japan.
- Camino behaviour is unchanged, apart from the Bulletin route suggestions noted in the spec.
- New trip codes are added in Admin → Routes only, never in code.
- Production migration and the live Insightly replay need the owner's yes.

## Review Focus

- A booking whose route is changed to another destination's route moves to that destination (Task 1 test).
- Direct `update bookings set destination` without a route change is left alone, so existing tests and data still pass (Task 1 test).
- ITD wins over IT, and FRC stays Le Puy even next to broad prefixes (Task 1 logic test).
- An old cookie or URL holding a destination id still opens the picker if invalid (`isDestination` unchanged; covered by existing code).
- Editing a booking whose route is now switched off still shows that route (BookingSection already keeps `r.id === b.route_id`).

---

### Task 1: Migration 0018: route destinations

**Files:**
- Create: `supabase/migrations/0018_route_destinations.sql`
- Test: `tests/db.test.ts`, `tests/logic.test.ts`

- [ ] Write DB test `routes carry a destination and bookings take it from their route`: insert a booking on the `United Kingdom` route → `destination = 'uk'`; update its `route_id` to `Dolomites` → `alps`; `update bookings set destination='nz'` without changing the route → stays `nz`; `insert into tasks(..., destination) values (..., 'jp')` succeeds; `routes` rows exist for every prefix in the spec table, with ITD/NOS/NOL/SLO set to `alps` and POM set to `camino`.
- [ ] Write logic test `owner prefix mapping`: using the seeded prefixes, `matchRoute` gives ITD2CT→Dolomites, ITV1LT→Italy, FRC140→Le Puy, SLO108→Slovenia, NOL210→NOL, NOS110→St Olavs Way, POM107→Madeira Island (Portugal), JPK1KK→Japan, UKW113→United Kingdom.
- [ ] Run `npx vitest run tests/db.test.ts`. It should fail.
- [ ] Write the migration. Drop and re-add the `*_destination_check` on bookings, tasks, bulletins and complaints with the 7 ids. Add `routes.destination` (not null, default `camino`, same check). Insert the routes with `on conflict (name) do nothing`. Add the trigger function `set_booking_destination()` as `before insert or update of route_id on bookings`.
- [ ] Run `npx vitest run`. Everything should pass.
- [ ] Commit.

### Task 2: Destinations open everywhere

**Files:** `src/lib/destination.ts`, `src/app/(app)/destinations/page.tsx`, `src/components/DestinationBar.tsx`, `src/app/(app)/{bookings,complaints,bulletin,tasks}/page.tsx`

**Produces:** `DESTINATIONS: { id, name, allRoutes }[]` (no `live`), `allRoutesLabel(id: DestinationId): string`.

- [ ] `DESTINATIONS` adds `{ id: 'it', name: 'Italy' }` and `{ id: 'jp', name: 'Japan' }`. Each entry gets `allRoutes` (Camino: `All Camino routes`; the others: `All <name> routes`). Remove `live`.
- [ ] Destinations page: add `ART` entries for it (icon `Landmark`, "Walking holidays across Italy") and jp (icon `Flower2`, "Walking holidays across Japan"). Every card becomes a link. Remove the coming-soon branch.
- [ ] Delete `DestinationComingSoon`. Remove the `dest !== 'camino'` returns in the four pages.
- [ ] Bookings page: pass the routes filtered to `r.destination === dest` to the filters and the new-booking form.
- [ ] Run `npm run typecheck`. Expected: clean.
- [ ] Commit.

### Task 3: Shared pieces follow the destination

**Files:** `src/lib/data.ts`, `src/lib/issues.ts`, `src/app/(app)/bulletin/{page,actions}.ts(x)`, `src/app/api/booking-lookup/route.ts`, `src/components/VtRefField.tsx`, `src/app/(app)/bookings/[id]/page.tsx`, `src/app/(app)/admin/routes/{page,actions}.ts(x)`

- [ ] `fetchRefs` selects and types `destination: string` on routes.
- [ ] Bulletin: the datalist is `[allRoutesLabel(dest), ...active routes of dest]`. The default `route_label` in the actions and the form is `allRoutesLabel(await getDestination())`. The title placeholder is `e.g. <name> Reminders 2028`. Delete `ROUTE_LABELS`.
- [ ] Booking lookup: return `destination: destinationName(...)` when `isDestination`, otherwise the raw value. Delete `NAMES` in VtRefField and render `h.destination`.
- [ ] Booking page: pass BookingSection the routes where `destination === b.destination`, plus the booking's current route.
- [ ] Admin → Routes: a destination select on each row and on the add form (options from `DESTINATIONS`), validated with `isDestination` in both actions. Help text says to use this for new codes.
- [ ] Run `npm run typecheck && npx vitest run`. Expected: clean.
- [ ] Commit.

### Task 4: Verify in the running app

- [ ] Run `npm run build`. It should succeed.
- [ ] Apply the migrations to local Supabase and start the dev server.
- [ ] Replay (owner's yes required first, since it needs migration 0018 in production): POST each still-missing skipped opportunity id to `/api/insightly?dry=1` and report the created/skipped counts.
- [ ] Check the picker shows 7 open cards. For Camino, UK and ALPS, open Bookings, Client issues, Bulletin and Tasks; create a task and a bulletin under UK; check the Admin → Routes destination select. Check there are no console errors.
