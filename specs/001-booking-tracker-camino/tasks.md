# Tasks

Last reviewed 27 Nov 2026. Details and reasons are in `specs/NOTES.md`.

## Done
- [x] Schema, RLS, permissions, history and audit (`supabase/migrations` 0001 to 0013)
- [x] Rules: dates, numbers, outstanding items, list filters, import parser; 84 tests passing
- [x] Sign-in (Google, domain check in callback, trigger and permissions function), no-access page, session proxy
- [x] Bookings list: saved views, filters, search, paging, month pills, outstanding count, do-not-contact marker
- [x] New booking, booking page: trail, checklist, travellers, details with conflict check, Ops log, CS log and add-ons, notes, change history, cancel/restore/complete, admin delete with typed confirmation
- [x] Admin: users and roles (add, invite, change role, inactive, delete), routes, import (preview, commit, undo), CSV export (logged)
- [x] Client issues, destination bulletin, tasks (Ongoing / Overdue / Completed), dashboard (spec 003)
- [x] Destination picker and switcher, collapsible sidebar, pop-up editing, saved-message toasts, icon actions
- [x] Security: HTTPS, security headers, idle and maximum session limits, generic sign-in error, locked-down grants
- [x] Insightly intake endpoint (spec 002) and Insightly workflow created
- [x] Favicon (RAW Travel hiker)

## In progress
- [ ] Insightly live test: first booking arriving from the webhook (45753872 re-trigger); decide the old-opportunity rule

## Not done
- [ ] Group trips screen and group import (FR-070)
- [ ] Bulk reassign screen (FR-052)
- [ ] Browser E2E tests against a live Supabase
- [ ] Log refused sign-ins (FR-101)
- [ ] Backups and a tested restore (FR-102)
- [ ] Initials mapping (A9, deferred)
- [ ] Five companion documents: security rules, login rules, data rules, threat map, launch checklist
- [ ] Confirm assumptions A2 and A6 with the team leader
- [ ] Finish Google sign-in testing, then remove demo password users and the `PASSWORD_LOGIN` code
- [ ] Supabase "Leaked password protection" toggle (dashboard, owner action)
- [ ] Real 2027 import and reconciliation, pilot (SC-001, SC-003)

## Planned (waiting for approval)
- [ ] Blue, white and gold re-theme (sample design published; implementation waits for approval)
- [ ] Public Privacy Policy and Terms of Service pages (built, then removed on request; recoverable from git commit 87628d1)

## Planned from the 27 Nov merge (not started)
- Statuses to Open/WON/LOST/Abandoned/Suspended, with a migration and mapping of the 236 existing bookings.
- Hotel reservation item and supplier states; outstanding-items rule.
- Insightly webhook updates to existing bookings (needs field mapping and conflict rule); workflow criteria add LOST/Abandoned/Suspended.
- VT reference optional until WON; PAX versus traveller list warning.
- Remove Import code (after owner confirms); hide group trips.
- Benchmark list at 5,000 synthetic bookings.
