---
description: "Task list for Insightly Booking Sync"
---

# Tasks: Insightly Booking Sync

**Input**: `/specs/004-insightly-sync/` (spec.md, plan.md)

**Tests**: Included. The mapping and the apply function decide what overwrites client data, so each gets tests first.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files)
- **[Story]**: US1 to US5 from spec.md

## Phase 1: Setup

- [x] T001 Owner answered Q1 to Q3 (28 Nov 2026)
- [ ] T002 Confirm Vercel plan (sets sweep frequency in plan.md)

## Phase 2: Foundational (blocks all stories)

- [x] T003 Write `supabase/migrations/0018_insightly_sync.sql`: `opportunity_name`, `insightly_values`, `change_history.source`, `log_changes()` source, `apply_insightly_update()`, `insightly_sync_state`
- [x] T004 [P] DB tests in `tests/db.test.ts`: staff edit → source `app`; RPC edit → source `insightly`; unchanged patch → 0 rows; RPC refused for `authenticated`
- [x] T005 [P] Money parser + tests in `tests/logic.test.ts` (`"$1,234.00"`, blank, words)
- [x] T006 Split `mapOpportunity` into `gate` + `ownedFields` in `src/lib/insightly.ts`; existing tests still pass
- [ ] T007 Copy 0018 to `/mnt/project-files/migrations/`; owner runs it in the SQL Editor; verify read-only

**Checkpoint**: mapping and apply ready.

## Phase 3: US1 - Insightly changes update the booking (P1) 🎯 MVP

- [x] T008 [P] [US1] Tests: each Insightly-owned field mapped per the spec table; blank omitted; app-owned fields never in the patch
- [x] T009 [US1] Implement field rules in `ownedFields` (description, date booked, depart home date, travel agent incl. `Agent__c`, sales agent from User Responsible, price from deposit + balance)
- [x] T010 [US1] `src/lib/insightly-sync.ts`: `applyOpportunity(id, { dry })` → create, link-by-VT, or update
- [x] T011 [US1] Webhook uses `applyOpportunity`; audit `updated` / `unchanged`; `INSIGHTLY_SYNC_UPDATES=dry|on` switch
- [x] T012 [US1] Review checks: date-in-name mismatch, route change, VT clash → `needs_review` + note

## Phase 4: US2 - Status follows Insightly (P1)

- [x] T013 [P] [US2] Tests: OPEN→WON sets deposit date only when blank; WON→LOST keeps booking, adds note with state reason; WON→OPEN keeps deposit date and flags; admin edit survives an unchanged Insightly value (FR-009a)
- [x] T013a [US2] Dashboard and Ops workloads exclude LOST, Abandoned, Suspended (FR-012a)
- [x] T014 [US2] Implement status + deposit rule (FR-011, FR-012) in `ownedFields` / `applyOpportunity`
- [ ] T015 [US2] Owner adds LOST, SUSPENDED, ABANDONED to the Insightly workflow criteria
- [x] T016 [US1] FR-016: Dietary and medical saves instantly on the traveller form (checklist items already autosave)

## Phase 5: US3 - Contact details reach the lead traveller (P2)

- [x] T017 [P] [US3] Tests: contact first/last name, dietary and the five medical items → lead traveller only
- [x] T018 [US3] Read `CONTACT_FIELD_12`, `CONTACT_FIELD_43` in `fetchOpportunity`; lead patch in `ownedFields`

## Phase 6: US4 - Nothing is missed (P2)

- [x] T019 [US4] `src/app/api/insightly/sweep/route.ts`: changed opportunities and contacts since `last_swept_at`, paged, same apply path, audit counts
- [x] T020 [US4] Add cron to `vercel.json`
- [x] T021 [US4] Admin > Settings shows last sweep time and result

## Phase 7: US5 - Show which values come from Insightly (P3)

- [x] T022 [US5] Booking details: badge + "Edit in Insightly" link for fields in `insightly_values`; read-only for non-admins, editable for admins; server actions enforce it
- [x] T023 [P] [US5] History tab shows "Insightly" as author
- [x] T024 [P] [US5] Labels: "Date booked", "Passenger count"; bookings search includes opportunity name

## Phase 8: Polish

- [ ] T025 Update `specs/002-insightly-intake/spec.md` (FR-I10, FR-I13, FR-I14 → link here), `specs/NOTES.md`, `HANDOFF.md`
- [ ] T026 Dry-run phase 2 to 3 days, review audit log, then switch updates on
- [ ] T027 Two-week pilot; measure SC-002 from change history

## Dependencies

- Phase 2 blocks everything. US1 before US2 (same apply path). US3 and US4 can follow US1 in parallel. US5 needs `insightly_values` from T003 and can start after Phase 2.
