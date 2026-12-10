# Implementation Plan: Insightly Booking Sync

**Branch**: `004-insightly-sync` | **Date**: 2026-11-28 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-insightly-sync/spec.md`

> Owner confirmed all picks on 28 Nov 2026.

## Summary

Turn the create-only Insightly intake into a create-and-update sync. One mapping function produces the Insightly-owned values for a booking; one apply step writes only the fields that changed, through a database function that tags each history row with source "Insightly". The existing webhook calls it per opportunity; a new scheduled sweep calls it for everything Insightly reports as changed since the last run.

## Technical Context

**Language/Version**: TypeScript, Next.js 16 (App Router), existing repo

**Primary Dependencies**: `@supabase/supabase-js`, Insightly REST API v3.1 (Basic auth, existing `INSIGHTLY_API_KEY`)

**Storage**: Supabase Postgres (Sydney). Existing tables `bookings`, `travellers`, `change_history`, `audit_events`

**Testing**: Vitest (`tests/logic.test.ts` for mapping, `tests/db.test.ts` for database rules). No test may write to production

**Target Platform**: Vercel (route handlers + Vercel Cron)

**Constraints**: Insightly webhook carries only the record number and cannot send headers (secret stays in the address). Insightly API rate limits apply per day; the sweep reads changed records only. Vercel Hobby crons run at most daily; if the plan is Hobby the sweep is nightly next to the backup (16:00 UTC), otherwise every 3 hours.

**Scale/Scope**: a few hundred Camino opportunities a year; tens of changes a day.

## Constitution Check

No constitution file in the repo. Project rules applied instead (from `specs/NOTES.md` and owner decisions):

- One-way, never write to Insightly ✅
- Never write to production during development or tests ✅ (dry-run + test database)
- Migrations are plain SQL files the owner runs in the Supabase SQL Editor before the merge ✅
- Every change visible in history ✅ (FR-008)
- Branch + PR, no pushes to `main` ✅

## Design

### 1. Mapping (`src/lib/insightly.ts`)
- Split `mapOpportunity` into:
  - `gate(flat, now)`: the existing skip rules (state, 30-day/2027 rule, route, start date). Used **only when creating**.
  - `ownedFields(flat, contact, owner, routes, users)`: returns `{ booking: Partial<Booking>, lead: Partial<Traveller>, flags: string[] }` for the Insightly-owned fields in the spec table. Blank Insightly values are omitted (FR-007).
- Price: parse `OPPORTUNITY_FIELD_34` + `OPPORTUNITY_FIELD_35` as money text; divide by `PAX_Count__c` (Q2). Unreadable → omit + flag.
- Sales agent from `RESPONSIBLE_USER_ID` first, then `OWNER_USER_ID`.
- Travel agent: `Agent__c` → read linked record's name (one extra API read, cached per run), else `OPPORTUNITY_FIELD_15`.
- Contact: read dietary (`CONTACT_FIELD_12`/`_43`) and the five medical pairs into `dietary_medical`, one line per item answered Yes or with details.
- Discount: `DiscountAmount__c` as is (per passenger). Date booked: `OPPORTUNITY_FIELD_25`, else `DATE_CREATED_UTC`. Description: `OPPORTUNITY_DETAILS`.
- Checks: date in name ≠ trip start; trip-code prefix now matches another or no route.

### 2. Apply (`supabase/migrations/0018_insightly_sync.sql`)
- `bookings.opportunity_name text`, `bookings.insightly_values jsonb default '{}'` (last value received from Insightly per field; its keys are the Insightly-owned fields for the badge and lock). Same column on `travellers` for the lead traveller.
- The apply function compares each incoming value with `insightly_values`: unchanged → skip (keeps an admin's edit, FR-009a); changed → write the field and the new `insightly_values` entry.
- `change_history.source text not null default 'app'`.
- `log_changes()` reads `current_setting('app.change_source', true)` and writes it into `source`.
- `apply_insightly_update(p_booking uuid, p_booking_patch jsonb, p_lead_patch jsonb, p_fields text[]) returns int` — `security definer`, callable only by the service role. Sets `app.change_source = 'insightly'` locally, updates only keys whose value differs, updates the lead traveller (`is_lead = true`), returns the number of changed fields. One transaction, so a failure changes nothing.
- `insightly_sync_state` (single row): `last_swept_at timestamptz`.

### 3. Webhook (`src/app/api/insightly/route.ts`)
- Booking exists → `ownedFields` → RPC `apply_insightly_update` → audit `updated` (or `unchanged`).
- No booking, but `vt_ref` matches a booking without `insightly_id` → link (`insightly_id`, `insightly_url`), apply, flag `needs_review` (spec edge case, `[Proposed]`).
- No booking → existing create path (gate + insert), now also storing `opportunity_name` and `insightly_values`.
- Status change to LOST/ABANDONED/SUSPENDED → also add a note with `STATE_REASON`.
- `dry=1` returns the patch without writing (for testing against production safely).

### 4. Sweep (`src/app/api/insightly/sweep/route.ts`)
- Auth: `Authorization: Bearer ${CRON_SECRET}` (same as `/api/backup`).
- `GET /Opportunities/Search?updated_after_utc=<last_swept_at>` paged (`top`/`skip`), then for each opportunity whose `insightly_id` is in `bookings` (or that passes the create gate) run the same path as the webhook.
- `GET /Contacts/Search?updated_after_utc=...`, then `/Contacts/{id}/Links` → linked opportunities with bookings → update lead traveller.
- Work through both lists together, oldest change first, for up to 200 s (`workThrough`). Save `last_swept_at` every 10 items and at the end: the last item done, or the run's start less 10 min when all is done. Audit `insightly_sweep` with counts.
- `vercel.json`: add cron `/api/insightly/sweep`.

### 5. UI
- Booking details: fields in `insightly_values` show an "Insightly" badge and a link to `insightly_url`; read-only for non-admins, editable for admins. Server actions reject non-admin changes to those fields.
- Dashboard and Ops workload queries exclude LOST, ABANDONED, SUSPENDED.
- WON → OPEN: keep `deposit_paid`, set `needs_review` with a note.
- History tab: show "Insightly" as the author when `source = 'insightly'`.
- Rename "Booked" → "Date booked", "PAX count (from Insightly)" → "Passenger count".
- Bookings search includes `opportunity_name`.
- Admin > Settings: "Insightly sync: last run <time>, <n> updated, <n> failed".

### 6. Insightly settings (owner, no code)
- Workflow "Booking Tracker" criteria: add LOST, SUSPENDED, ABANDONED (FR-004).
- Optional second workflow on Contact edit is **not** needed: the sweep covers contacts.

## Project Structure

### Documentation (this feature)

```text
specs/004-insightly-sync/
├── spec.md
├── plan.md
└── tasks.md
```

### Source Code (repository root)

```text
src/lib/insightly.ts                    # mapping split: gate + ownedFields, contact dietary, money parsing
src/lib/insightly-sync.ts               # new: applyOpportunity(id) shared by webhook and sweep
src/app/api/insightly/route.ts          # webhook: update path
src/app/api/insightly/sweep/route.ts    # new: scheduled sweep
src/app/(app)/bookings/...              # read-only Insightly fields, labels, search
supabase/migrations/0018_insightly_sync.sql
tests/logic.test.ts                     # mapping tests
tests/db.test.ts                        # apply function + history source
vercel.json                             # sweep cron
```

**Structure Decision**: Stay inside the existing Next.js app; no new service.

## Rollout

1. Merge mapping + tests (no behaviour change for creates except the mapping changes in the spec table).
2. Owner runs `0018` in the SQL Editor; verify read-only.
3. Deploy webhook update path with `INSIGHTLY_SYNC_UPDATES=dry` (logs the patches it *would* apply) for 2 to 3 days; review the audit log.
4. Switch to `INSIGHTLY_SYNC_UPDATES=on`; add workflow criteria in Insightly.
5. Enable the sweep cron.
6. Two-week pilot measuring SC-002.

## Risks

| Risk | Mitigation |
|---|---|
| Sync overwrites good staff data with bad Insightly data | Blank never clears; dry-run phase; history shows every overwrite and can be reversed by hand |
| Insightly rate limit | Sweep reads changed records only; webhook reads 2 to 4 records per call |
| `log_changes()` change affects every table's history | Default `source = 'app'`; db test covers staff and sync edits |
| Legacy booking wrongly linked by VT reference | Flagged for review; link visible in history |
