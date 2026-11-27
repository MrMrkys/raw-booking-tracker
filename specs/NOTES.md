# Project notes: RAW Travel booking tracker

Last updated 27 Nov 2026. Purpose: one place to see what was accomplished, what is pending and what is being prepared for the next version. The spec files hold the item-by-item status (`specs/001`, `002`, `003`); this file holds the decisions, setup, open items, ideas and the merge plan. Never write secret values in these files, only names.

## 1. Where things stand
- **Live:** https://raw-booking-tracker.vercel.app (Vercel, deploys from GitHub `MrMrkys/raw-booking-tracker` on every push). Database: Supabase, Sydney.
- **Spec 001 (main):** 43 requirements done, 4 partly, 2 pending, 1 planned, 1 later phase, 10 removed (Import) (see the table at the top of the spec).
- **Spec 002 (Insightly intake):** built; the Insightly workflow exists; first live booking from the webhook not yet confirmed.
- **Spec 003 (issues, bulletin, tasks):** done.
- **Tests:** 75 passing (database rules and migrations, dates, lists, Insightly mapping); the import tests went with Import. No browser end-to-end tests.
- **Not yet in daily use:** reconciling Insightly against the 236 bookings and the pilot (SC-001, SC-003) have not started.

## 2. Decisions made (owner unless stated)
- 27 Nov answers: existing bookings WON if deposit paid, else Open, old status kept as legacy data; Insightly wins on its own fields and the app on checklist, notes, Ops and travellers, with overwrites in history; Import removed; opportunities older than 30 days ignored; lead times 60/90/45 confirmed and to be admin-editable; admin-managed add-on list; Date Requested kept; SC-001 reworded; a room-sharing pair is one booking; ESN and ESP confirmed; 8-hour session maximum. Still open: which Insightly fields an update overwrites (owner is mapping them).
- One booking per VT reference, travellers underneath. All agents see and edit all bookings. Margins and prices are visible to anyone who can see the booking (A7: revisit before launch).
- Checklist items use Not done / Done / Not applicable plus a note. One Ops owner plus a dated Ops log. The CS follow-up team is called **CS** in the app (the spec text still says "Manila" and "PI"; migration 0007 renamed it).
- Client data is stored in Sydney. Only group trips come from the workbook extras; blackout alerts, hotel requests and the price-adjustment log are later phases (A8).
- Sessions: 30 minutes idle (2-minute warning) and 8 hours maximum (5-minute warning; owner decision 27 Nov, was 10), settable with `SESSION_IDLE_MINUTES` and `SESSION_MAX_HOURS`.
- Sign-in: company Google accounts. The owner can invite named outside addresses (for example Gmail) in Admin > Users. Every failed sign-in shows one generic message, with no hints for attackers.
- Users are created without a role; the owner assigns roles by hand.
- UI rules: pages use the full width; row actions are icons with hover labels in a right-hand Actions column; deletes ask for confirmation (bookings need DELETE typed); editing happens in pop-up windows; saved messages fade after about 5 seconds and errors stay until dismissed; closing a pop-up returns to the page and filters the user came from.
- Tasks use the statuses Ongoing, Overdue, Completed.
- Insightly: bookings are created when an opportunity is created, Camino routes only (chosen by trip-code prefix), one-way, never written back.
- Favicon is the RAW Travel hiker icon. The sidebar logo uses it. There is no home-screen (Apple) icon.
- Privacy Policy and Terms of Service pages were built and then removed on request (recoverable from git commit 87628d1).

## 3. Setup and configuration (names only)
- **Vercel Production variables:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, `APP_SERVICE_ROLE_KEY` (used first by the Insightly intake), `INSIGHTLY_API_KEY`, `INSIGHTLY_WEBHOOK_SECRET`, temporary `PASSWORD_LOGIN`. Optional: `INSIGHTLY_API_URL`, `INSIGHTLY_CRM_URL`, `SESSION_IDLE_MINUTES`, `SESSION_MAX_HOURS`.
- The Supabase integration manages `SUPABASE_SERVICE_ROLE_KEY` and the `POSTGRES_*` variables, and they point at an old project. Do not rely on them.
- **Google sign-in:** OAuth client in Google Cloud, redirect set to the Supabase callback; consent screen app name `RAW Booking Tracker`. The sign-in screen still shows the Supabase address because Google shows the redirect address until branding is verified.
- **Insightly:** workflow "Booking Tracker", criteria "Current State equal to WON or OPEN", action "Fire WebHook" to the app's `/api/insightly` address with the secret in the address (Insightly cannot send headers). A separate Vuetrip webhook exists in the same account; do not change it.
- **Database changes:** migrations 0001 to 0013 are applied live; 0014 to 0016 (Import permission, Insightly statuses, supplier states) must be applied before the code that needs them is deployed. They were applied through the Supabase tools, not CI.
- **Git:** pushing to `main` deploys. Commit messages carry the Claude co-author trailer.

## 4. Open items and risks
**Needs the owner**
- Finish Google sign-in testing, then remove the demo password users and `PASSWORD_LOGIN` code.
- Turn on Supabase "Leaked password protection" (dashboard toggle).
- Choose a replacement for the Insightly webhook secret that only the owner has seen (earlier values were shown in chat). Add LOST, Abandoned and Suspended to the Insightly workflow criteria (FR-I14).
- Map which Insightly fields an update overwrites (OQ1), so Insightly updates can be built.
- If `SESSION_MAX_HOURS` is set in Vercel, change it to 8 or remove it.
- Assign roles to the users who were created without one.

**Needs building**
- Group trips screen and group import (FR-070). Bulk reassign (FR-052). Refused sign-in logging (FR-101). Backups and a tested restore plan (FR-102). Initials mapping (A9, deferred). Admin-editable "Needs attention" lead times (FR-024, A6 confirmed). Admin-managed add-on list (FR-064). Trip-code date warning on the booking form (FR-019). Browser end-to-end tests. Tablet-width sidebar auto-collapse (optional). Contrast check of dashboard chart colours.
- Five companion documents: security rules, login rules, data rules (including the retention period), threat map, launch checklist.

**Risks**
- Margins visible to everyone with booking access (A7): the change history, Admin-only export and the threat map are the protection.
- The Insightly webhook secret is in the web address (inside Insightly's admin settings only).
- Three advisor warnings remain on purpose (functions `can`, `log_event`, `my_permissions` run by signed-in users).
- Insightly owners that are not app users fall back to the first active admin, so bookings can land on the wrong person until owners exist in Admin > Users.

## 5. Ideas for the next version
- Blue, white and gold re-theme matching rawtravel.com: primary #25408f, secondary #4158d0, highlight #ffcb70, same liquid-glass layout, light and dark. A five-board sample design was published as a private canvas and is waiting for approval; nothing in the app has changed yet.
- Public Privacy Policy and Terms of Service pages (needed if Google brand verification is pursued).
- Sign-in screen showing "RAW Booking Tracker" instead of the Supabase address: a Supabase custom domain (paid add-on, needs a DNS record) or Google brand verification.
- Insightly: updates after creation, extra travellers, write-back (out of scope so far).
- Blackout alerts, hotel-request tracking, price-adjustment log (A8).
- Task reminders and notifications; bulk task actions.

## 6. Merge of the revised specs.md (done 27 Nov)
The 27 Nov revision ("MVP approved by client") is merged into `specs/001-.../spec.md` and `specs/002-insightly-intake/spec.md` with current numbering kept. Decisions recorded in the spec under "Session 2026-11-27" and in `REVIEW-new-vs-current.md`.
- Statuses follow Insightly (Open, WON after deposit, LOST, Abandoned, Suspended). `[Done]` (0015)
- Hotel reservation plus four supplier states on Hotel, Transfers, Bags. `[Done]` (0016)
- Insightly updates existing bookings by webhook; conflict rule decided 27 Nov, field mapping still open. `[Planned]`
- Import removed from the app. `[Done]` Group trips later phase.
- VT reference created at WON. PAX count and traveller list both kept, warn on mismatch. No visibility limits.
- Non-Camino routes later, each with own tables. "Manila" renamed CS Team.
- Benchmark list performance at 5,000 bookings (not yet run).
- Open questions list: spec section 10 (OQ1 to OQ10).
