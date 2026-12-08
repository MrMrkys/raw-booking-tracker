# Booking end date (design, approved 9 Dec 2026)

## Why
Upcoming features need to know when a walk finishes (and so how long it lasts). Today a booking only has `trip_start_date`.

## Meaning
**Trip end date = the last day of the walk.** Not the flight home (that would be a return counterpart of "Leaving Australia").

## Source
Insightly opportunity field **Return / End date = `OPPORTUNITY_FIELD_24`**, same `YYYY-MM-DDT00:00:00Z` shape as Trip Start Date (`OPPORTUNITY_FIELD_3`).
Sample 45757330: start `2027-03-31`, end `2027-04-09`, Insightly trip length `OPPORTUNITY_FIELD_45` = 10 (inclusive count, 9 nights).

## Approaches
- **A. Insightly-owned field, synced like Trip start date (chosen).** Reuses the webhook, sweep and update rules; never invents a date.
- B. A plus an estimate (start + route length) when blank. Rejected: routes store no length, and the app deliberately never guesses dates.
- C. One-time copy, then staff-edited. Rejected: breaks "Insightly wins on its own fields"; dates go stale.

## Design
- **Schema:** migration `0024`: `bookings.trip_end_date date null`; add `trip_end_date` to the owned-field list in `apply_insightly_update`. Applied by hand in Supabase before the code deploys.
- **Types / validation:** `types.ts` (`trip_end_date: string | null`), `schemas.ts` (optional `YYYY-MM-DD`; if set, not before the start date).
- **UI:** "Trip end date" next to Trip start date in `BookingFields.tsx`, with the Insightly badge; read-only for non-admins, editable by admins (same as start date).
- **Sync:** `ownedFields` puts `trip_end_date` from `day(f.OPPORTUNITY_FIELD_24)`; add to `INSIGHTLY_BOOKING_FIELDS`. Existing rules apply: blank never clears, changes only when Insightly changed it (`insightly_values`).
- **Duration:** derived, not stored: `end − start + 1` days (matches Insightly's 10 for the sample). One helper in `dates.ts`; returns null when either date is missing.
- **Backfill:** one-off admin run, dry run first, over every Insightly-linked booking: the booking's own opportunity (`bookings.insightly_id`), else its lead traveller's (`travellers.insightly_id`). Writes only `trip_end_date`, only where the tracker's end date is blank (later changes are kept in step by the sync). Reports counts: filled, blank in Insightly, end before start, failed.

## Edge cases
- Blank in Insightly: stays blank, no note.
- End before start: not written; booking gets a "From Insightly, please check" note and needs-review, like other checks.
- Old-sheet bookings with no Insightly link: stay blank.
- Date formats: parsed by the existing `day()` helper used for the start date.

## Non-goals
Storing `OPPORTUNITY_FIELD_45`; writing back to Insightly; showing the end date in lists, dashboard or exports (later features).

## Left to the builder
Where the backfill button lives (Admin > Insightly is the natural home); test cases for mapping, the duration helper and end-before-start.
