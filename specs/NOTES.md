# Project notes: RAW Travel booking tracker

Last updated 27 Nov 2026. Purpose: one place to see what was accomplished, what is pending and what is being prepared for the next version. The spec files hold the item-by-item status (`specs/001`, `002`, `003`); this file holds the decisions, setup, open items, ideas and the merge plan. Never write secret values in these files, only names.

## 1. Where things stand
- **Live:** https://raw-booking-tracker.vercel.app (Vercel, deploys from GitHub `MrMrkys/raw-booking-tracker` on every push). Database: Supabase, Sydney.
- **Spec 001 (main):** 48 of 56 requirements done, 6 partly, 2 pending (see the table at the top of the spec).
- **Spec 002 (Insightly intake):** built; the Insightly workflow exists; first live booking from the webhook not yet confirmed.
- **Spec 003 (issues, bulletin, tasks):** done.
- **Tests:** 84 passing (database rules, import, dates, lists). No browser end-to-end tests.
- **Not yet in daily use:** the real 2027 import and the pilot (SC-001, SC-003) have not started.

## 2. Decisions made (owner unless stated)
- One booking per VT reference, travellers underneath. All agents see and edit all bookings. Margins and prices are visible to anyone who can see the booking (A7: revisit before launch).
- Checklist items use Not done / Done / Not applicable plus a note. One Ops owner plus a dated Ops log. The CS follow-up team is called **CS** in the app (the spec text still says "Manila" and "PI"; migration 0007 renamed it).
- Client data is stored in Sydney. Only group trips come from the workbook extras; blackout alerts, hotel requests and the price-adjustment log are later phases (A8).
- Sessions: 30 minutes idle (2-minute warning) and 10 hours maximum (5-minute warning), settable with `SESSION_IDLE_MINUTES` and `SESSION_MAX_HOURS`.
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
- **Database changes:** migrations 0001 to 0013 are in `supabase/migrations` and applied live. They were applied through the Supabase tools, not CI.
- **Git:** pushing to `main` deploys. Commit messages carry the Claude co-author trailer.

## 4. Open items and risks
**Needs the owner**
- Confirm assumptions A2 (a sharing pair is one booking) and A6 (Needs attention lead times 60, 90 and 45 days).
- Confirm route code prefixes (ESN and ESP were inferred).
- Finish Google sign-in testing, then remove the demo password users and `PASSWORD_LOGIN` code.
- Turn on Supabase "Leaked password protection" (dashboard toggle).
- Choose a replacement for the Insightly webhook secret that only the owner has seen (earlier values were shown in chat). Decide the rule for old opportunities (workflow fires on every edit; change it to creation only, or add "ignore opportunities older than N days").
- Decide whether to tighten the 10-hour maximum session (spec cites 4 to 8 hours).
- Assign roles to the users who were created without one.

**Needs building**
- Group trips screen and group import (FR-070). Bulk reassign (FR-052). Refused sign-in logging (FR-101). Backups and a tested restore plan (FR-102). Initials mapping (A9, deferred). Configurable "Needs attention" lead times (FR-024). Trip-code date warning on the booking form (FR-019). Browser end-to-end tests. Tablet-width sidebar auto-collapse (optional). Contrast check of dashboard chart colours.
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

## 6. Merge plan for the revised specs.md
- A first-draft `specs.md` (dated 22 Nov, "Draft, awaiting clarification review") exists on the owner's computer. It is **older** than `specs/001-.../spec.md`: it still holds the open `[NEEDS CLARIFICATION]` markers that the clarification rounds closed. They are not the same file, so neither should be deleted until the revision replaces them.
- Where the first draft disagrees with decisions already made, **the decisions win**: margins visible to Finance and Admin only (now everyone), agents see their own bookings (now all), medical details hidden from Finance (now visible), field-level hiding at the data layer (not done, by design), no session length (now 30 minutes / 10 hours), traveller count left as an open question (now several travellers per booking, FR-016), 5,000-booking list target (now 2,000), "Manila Team" role (now CS), price pp "less DIS" calculated (kept).
- Section numbering differs: the draft has 14 sections with companion documents and planning inputs inside the spec; the current spec keeps technology in `plan-inputs.md`.
- Everything from section 5 above, plus any ideas in the revised file, should be added as new tagged items (`[Planned]`) so the status table keeps counting them.
