# Tasks

Last reviewed 27 Nov 2026. Details and reasons are in `specs/NOTES.md`.

## Done
- [x] Schema, RLS, permissions, history and audit (`supabase/migrations` 0001 to 0017)
- [x] Rules: dates, numbers, outstanding items, list filters; 75 tests passing (import tests removed with Import)
- [x] Sign-in (Google, domain check in callback, trigger and permissions function), no-access page, session proxy
- [x] Bookings list: saved views, filters, search, paging, month pills, outstanding count, do-not-contact marker
- [x] New booking, booking page: trail, checklist, travellers, details with conflict check, Ops log, CS log and add-ons, notes, change history, status change (Open, WON, LOST, Abandoned, Suspended), admin delete with typed confirmation
- [x] Admin: users and roles (add, invite, change role, inactive, delete), routes, CSV export (logged). Import removed 27 Nov (OQ8)
- [x] Client issues, destination bulletin, tasks (Ongoing / Overdue / Completed), dashboard (spec 003)
- [x] Destination picker and switcher, collapsible sidebar, pop-up editing, saved-message toasts, icon actions
- [x] Security: HTTPS, security headers, idle and maximum session limits, generic sign-in error, locked-down grants
- [x] Insightly intake endpoint (spec 002) and Insightly workflow created
- [x] Favicon (RAW Travel hiker)
- [x] 27 Nov decisions: Insightly statuses with the 236 bookings migrated (0015), Hotel reservation and supplier states (0016), Import removed (0014), 8-hour session maximum, Insightly skips opportunities older than 30 days

## In progress
- [ ] Insightly live test: first booking arriving from the webhook (45753872 re-trigger); old-opportunity rule done (30 days)

## Not done
- [ ] Group trips screen and group import (FR-070)
- [x] Bulk reassign screen (FR-052)
- [x] Browser E2E tests (`npm run e2e`): public part runs locally; the booking flow is written but waits for a test Supabase project to run against
- [x] Log refused sign-ins (FR-101)
- [x] Backups and a tested restore (FR-102)
- [ ] Initials mapping (A9, deferred)
- [ ] Five companion documents: security rules, login rules, data rules, threat map, launch checklist
- [ ] Confirm assumptions A2 and A6 with the team leader
- [x] Finish Google sign-in testing, then remove the `PASSWORD_LOGIN` code (demo users in Supabase still to delete)
- [ ] Supabase "Leaked password protection" toggle (dashboard, owner action)
- [ ] Real 2027 import and reconciliation, pilot (SC-001, SC-003)

## Planned (waiting for approval)
- [ ] Blue, white and gold re-theme (sample design published; implementation waits for approval)
- [ ] Public Privacy Policy and Terms of Service pages (built, then removed on request; recoverable from git commit 87628d1)

## Planned from the 27 Nov merge
- [x] Statuses to Open/WON/LOST/Abandoned/Suspended, with a migration and mapping of the 236 existing bookings.
- [x] Hotel reservation item and supplier states; outstanding-items rule.
- [ ] Insightly webhook updates to existing bookings (conflict rule decided; waits for the owner's field mapping); workflow criteria add LOST/Abandoned/Suspended (owner, in Insightly).
- [x] PAX versus traveller list warning; trip-code date warning (FR-019). [ ] VT reference hint until WON.
- [x] Remove Import code. [ ] Hide group trips.
- [x] Admin-editable "Needs attention" lead times (FR-024) and admin-managed add-on list (FR-064), Admin > Settings (0017).
- [ ] Benchmark list at 5,000 synthetic bookings.
