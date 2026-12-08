# App speed: pages and tabs load slowly (design)

Date: 8 Dec 2026. Status: awaiting owner approval.

## Intent

Every page and tab feels laggy (owner, 8 Dec 2026). Staff should be able to click between pages and tabs without waiting.
The trigger is growth: the backfill took the app from about 280 bookings to 1,108.

## What was measured (production, 8 Dec 2026)

| Page | Click until loaded |
|---|---|
| Dashboard | ~5.3 s |
| Bookings (destination chosen) | ~4.5 s |
| Client issues, Bulletin, Tasks | ~1.1–1.5 s |
| Insightly tabs | ~1–2 s |

Causes, largest first:

1. **Permission check runs once per row.** All 49 row-level security policies on 21 tables call `can('…')` directly.
   `can()` is `SECURITY DEFINER` with a fixed `search_path`, so Postgres cannot inline it and calls it for every row,
   and each call runs `my_permissions()`. The Bookings/Dashboard read (1,108 bookings with travellers, checklist items, add-ons)
   took **1,626 ms** this way against **49 ms** with the check evaluated once.
2. **Bookings and Dashboard read every destination.** `fetchBookings()` loads all 1,108 bookings in pages of 1,000,
   one after another, then the page keeps the chosen destination (283 for Camino).
3. **Repeated work per click.** The sign-in is checked in the request proxy and again by the page. Insightly Activity
   runs 3–4 lookups one after another and refetches all 300 events when a filter button (All / New / Skipped…) is pressed.
4. **Nothing is reused between clicks.** Going back to a page just visited reloads it from the server.

## Goals

- Bookings and Dashboard load in about 1 s; other pages and tabs feel near instant.
- Speed holds as bookings keep growing.

## Non-goals

- No change to who can see or change what. No change to what any page shows.
- No redesign of pages; no new loading screens beyond what exists.

## Anti-goals

- Weakening access control to gain speed (for example reading bookings with the service key).
- Staff seeing stale data right after they save something.

## Approaches considered

1. Fix the permission check (database only). Largest gain, every page, no visible change.
2. Load only what each page needs (code). Smaller gain now, keeps pages fast as data grows.
3. Reuse recently visited pages in the browser for 30 s. Instant back-and-forth; a revisited page can be up to 30 s old.

**Owner chose all three (8 Dec 2026).**

## The design

1. **Migration 0023: evaluate permissions once per query.** Recreate each of the 49 policies with `can('x')`
   replaced by `(select can('x'))`, so Postgres runs it once per statement. Same predicates, same roles, same tables.
   A test asserts every policy in `public` still uses `can(` only inside `(select …)`, and the existing database tests
   (PGlite) must still pass, proving access is unchanged.
2. **Load less.**
   - `fetchBookings(sb, destination?)` filters by destination in the query. Bookings and Dashboard pass the chosen
     destination. The CSV export keeps loading everything.
   - The page no longer repeats the sign-in check the proxy already did, where that is safe: `getSession` stays the
     single source in the page (it is already cached per request); the proxy keeps its check because it enforces the idle and
     maximum session limits. *(Builder's call: if removing either check weakens the session limits, keep both and note it.)*
   - Insightly Activity runs its booking and traveller lookups together, and its filter buttons switch on the page
     without a server round trip (the 300 events are already loaded).
3. **Reuse recently visited pages for 30 s.** Set `experimental.staleTimes.dynamic = 30` in `next.config.ts`.
   Saving through the app already calls `revalidatePath` / `router.refresh`, which clears the cached page, so staff
   see their own changes at once. Changes made by someone else, or by Insightly, can take up to 30 s to show on a page
   you are revisiting.

## Constraints

- Next.js 16.4.6 (`staleTimes` is experimental in this version; read `node_modules/next/dist/docs` before changing config).
- Supabase project `xkibzgvuwaidhlydilae`; migrations are applied with the Supabase tools and committed under `supabase/migrations`.
- Vercel deploys `main` to production.

## Done when

- Dashboard and Bookings load in about 1 s on production, measured the same way as above.
- All tests pass (129 today, plus the new policy test), typecheck clean, production build passes.
- Nobody's access changes: the existing access tests pass unchanged.

## Left to the builder

- Exact migration text (drop and recreate each policy in one transaction).
- Whether the idle-session cookie still updates often enough with the 30 s page reuse (it updates on any server request
  after 30 s; confirm the idle sign-out still behaves).
