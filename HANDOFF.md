# Handoff: RAW Travel Booking Tracker

Prepared 27 Nov 2026, last updated 8 Dec 2026 (see "Status at 8 Dec 2026" at the bottom: it replaces the older "Next work" lists). Read this first, then `specs/NOTES.md`.

## What this is
Internal booking tracker for RAW Travel (Camino routes) replacing per-agent Google Sheets. Owner is the Team Leader (@rawtravel.com, Asia/Singapore). Bookings arrive from Insightly by webhook; staff manage checklists, ops and CS follow-up here.

## Where it lives
- Live: https://raw-booking-tracker.vercel.app (Vercel team slug `mr-mrkys`, project `raw-booking-tracker`)
- Repo: `MrMrkys/raw-booking-tracker`. Push to `main` auto-deploys (about 90 s).
- Database: Supabase, Sydney, project id `xkibzgvuwaidhlydilae`. Migrations 0001 to 0021 applied live; any newer one in the repo must be applied (MJ runs the SQL by hand, not CI) before deploying the code that needs them.
- Live data (8 Dec): 280 bookings: 236 from the old sheets, 44 created from Insightly. 417 travellers carry an Insightly opportunity number.

## Stack and commands
Next.js 16 App Router + Server Actions, React 19, TypeScript, Tailwind v4 tokens, zod 4, `@supabase/ssr`, Vitest + PGlite.
- `npm run dev`, `npm run build`, `npm run typecheck`, `npm test` (75 tests passing)
- Stale `.next` cache can give false type errors after deleting pages; delete `.next` and retry.
- Before pushing from a cloud session: `git remote set-url origin https://github.com/MrMrkys/raw-booking-tracker`.

## Document map (status on every item)
- `specs/001-booking-tracker-camino/spec.md`: main spec, merged with the 27 Nov revision. Tags: `[Done] [Partly] [Pending] [Planned] [Later phase] [Removed from scope] [Unconfirmed]`. Open Questions in section 10 (OQ1 to OQ10).
- `specs/001-.../plan-inputs.md`, `plan.md`, `tasks.md`: stack, plan, task list.
- `specs/002-insightly-intake/spec.md`: webhook intake rules and test log.
- `specs/003-issues-board-tasks/spec.md`: issues, bulletin, tasks.
- `specs/NOTES.md`: decisions, setup, open items, ideas. `specs/REVIEW-new-vs-current.md`: D1 to D19 review and decisions.

## Key code
- `src/proxy.ts`, `src/lib/supabase/proxy.ts`: auth gate. Open paths: `/login`, `/icon.png`, `/auth/*`, `/api/insightly`.
- `src/app/api/insightly/route.ts`: POST only. Secret via `x-webhook-secret` header or `?key=`. Audits every call (created, duplicate, skipped, failed, dry_run, no_id). `?dry=1` maps without creating.
- `src/lib/insightly.ts` (mapping, trip-code fallback from the opportunity name), `src/lib/webhook-id.ts` (finds the id in any payload shape).
- `src/lib/session-timeout.ts`: 30 min idle (2 min warning), 8 h max (5 min warning).
- RLS uses `can()` and `role_permissions`; audit table is `audit_events` (time column is `at`).
- Import was removed on 27 Nov; the `import_batches` table stays so imported bookings keep their origin.

## Environment variable names (never commit values)
Vercel Production: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, `INSIGHTLY_API_KEY`, `INSIGHTLY_WEBHOOK_SECRET`, `APP_SERVICE_ROLE_KEY` (used first by intake), `SUPABASE_SERVICE_ROLE_KEY` (fallback, managed by the Supabase integration), optional `INSIGHTLY_API_URL`, `INSIGHTLY_CRM_URL` (region na1), `SESSION_IDLE_MINUTES` and related. The owner will replace the webhook secret themselves; do not print or generate secrets in chat.

## Owner preferences (standing)
Full-width pages; icon actions with hover labels in a right-hand Actions column; confirm before delete; pop-up windows for editing; saved messages auto-fade (errors persist); generic sign-in error with no hints. Ask clarifying questions before building when requested; do not build when asked only to review.

## Decisions from 27 Nov (merged in the spec)
Statuses follow Insightly (Open, WON only after deposit, LOST, Abandoned, Suspended). App updates bookings from the Insightly webhook (field mapping "later"). Hotel reservation added; Hotel, Transfers, Bags use Pending confirmation / Almost complete / Complete / Cancelled. Keep PAX count and traveller list, warn on mismatch. No visibility limits. VT reference created at WON. No Import in the web app; group trips later; Ops log and CS log stay. Other routes later, each with own tables. "Manila" is now CS Team.

## Owner answers (27 Nov, second round)
All answered except which Insightly fields an update overwrites (OQ1, the owner is mapping them). See the "Session 2026-11-27 (owner answers)" block in the main spec. Built: statuses (0015), supplier states (0016), Import removed (0014), 8-hour session, 30-day rule for old opportunities.

## Next work, 27 Nov (superseded: see "Status at 8 Dec 2026")
Done 27 Nov: migrations 0014 to 0017 live, admin lead times and add-on list, PAX and trip-code warnings, Insightly intake proven (45753872, 45634287), walks in 2027 or later always come in. Bulk reassign (Admin > Reassign), refused sign-in logging, nightly backups with a tested restore (Admin > Backups), Playwright browser tests (`npm run e2e`).
1. Set `CRON_SECRET` in Vercel so the nightly backup runs (Back up now works without it).
2. Create a test Supabase project so `e2e/booking-flow.spec.ts` can run (it refuses production).
3. Insightly updates to existing bookings once the field mapping arrives; add LOST/Abandoned/Suspended to the Insightly workflow criteria.
4. Google sign-in tested 27 Nov; password sign-in code removed. Delete the demo password users in Supabase and the `PASSWORD_LOGIN` variable in Vercel.
5. Benchmark the list at 5,000 synthetic bookings locally (never against live data). VT reference hint.

## Other backlog
Re-theme to blue/white/gold (sample canvas approved? awaiting; no code changed). Google consent-screen app name still shows the Supabase domain (custom domain or brand verification undecided). Supabase "Leaked password protection". Off-site copy of backups (they live in the same Supabase project). Companion documents. Public home, privacy and terms pages exist for Google branding verification.

## Gotchas
- Insightly's webhook form sends no custom headers or body, so the secret travels in the URL. Keep it out of chat and files.
- Hobby plan runtime logs last about 1 hour.
- Mock testing: a local mock Supabase server plus `next dev -p 3111` was used; not in the repo.

## 28 Nov 2026: Insightly sync and booking page layout (PR 15, specs 004 and 005)
- Migration 0018 (`/mnt/project-files/migrations/pr15-apply-0018.sql`) must be run before merging.
- `INSIGHTLY_SYNC_UPDATES`: unset or `dry` logs what an update would change (audit log `would_update`); `on` applies it. Start with dry.
- Daily catch-up sweep `/api/insightly/sweep` (Vercel cron 16:30 UTC, CRON_SECRET). Last run shows in Admin > Settings.
- Insightly fields carry a badge; read-only for non-admins (enforced in `bookings/actions.ts`), editable by admins with no write-back.
- Booking page: one save bar for the record (Booking details, Special requests, Ops owner, contact permission, CS follow-up), pop-ups for route/VT change, date-rule override, status, traveller removal. History in plain sentences (`src/lib/history-text.ts`).

## Status at 8 Dec 2026

### Done since 28 Nov (all merged and live)
- PRs 15 to 20: Insightly sync (spec 004), booking page layout (spec 005), sales agent only from User Responsible, multi-passenger grouping, temporary Insightly views, five design changes. PR 21 layout, PR 22 activity wording, PR 23 (1 Dec): only walks starting 1 Jan 2027 or later are tracked.
- Sync updates are ON (`INSIGHTLY_SYNC_UPDATES=on`; set `dry` and redeploy to pause). Rules: Insightly wins on its own fields, app wins on the rest, a blank in Insightly never clears app data, a field changes only when Insightly itself changed it (`insightly_values` remembers what was last received).
- 7 Dec cross-check (PRs 24, 25, 26; migration 0021): MJ's sheet `Camino bookings.xlsx` mapped 352 travellers on 148 old-sheet bookings to their own Insightly opportunities. All 352 are now linked (Travellers tab shows "Opportunity N"). 136 bookings also took the safe fields (status, deposit date, sales agent, price, discount, dates, opportunity name, travel agent). Kept as in the tracker: first and last names (Insightly has nicknames), trip description, dietary/medical, VT reference (82 differ in Insightly), and a price of 0. 13 travellers on 12 bookings were linked only (trip, date or status differs in Insightly). 4 Insightly-made duplicate bookings were deleted (backup `backups/2026-12-07-duplicates-delete.json`; pre-apply backup `backups/2026-12-07-pre-crosscheck-apply.json`).
- Admin > Insightly is one page with an Activity / Cross-check card toggle (PR 26). The old `/admin/insightly/crosscheck` address redirects.

### Pending (MJ or staff)
1. Daily catch-up check, highest priority: see "Not working" item 1.
2. 142 bookings carry a new "From Insightly, please check: Passenger count is blank in Insightly, so the price is for one traveller; confirm it" note and the needs-review flag, created by the cross-check Apply on 7 Dec. They are noise for old bookings. Cleanup (delete those 142 notes, clear the flag) was offered to MJ and is not done.
3. 12 held bookings need a person to fix the trip, date or status in Insightly or the tracker: A36709, A36739, A36767, A36777, A36839 (Insightly has the Part B leg FRC1CL), A36905, A36945, A36949 (SUSPENDED in Insightly, WON here), A37066, A37100 (May Isaac is ESC1WG 1 Sep in Insightly), A37221, A37230. They are linked at traveller level only; their bookings are not linked to an opportunity, so nothing changes on them until someone decides.
4. 88 old-sheet bookings were not in MJ's sheet, so they have no Insightly link. Send a sheet to do the same for them.
5. VT references: 82 bookings keep the tracker's number while Insightly has a different one (MJ: the tracker's is right). MJ chose "keep as is", so if someone edits that field in Insightly later, the sync will copy the new number over the tracker's.
6. Remove later (MJ to say when): the temporary Insightly activity views, the cross-check page code (`src/lib/insightly-crosscheck.ts`, `admin/insightly/crosscheck`) and the table `insightly_crosscheck` (it is in the nightly backup list; drop the table and its entry in `src/lib/backup.ts` together).
7. Find out who removed `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from Vercel (see "Not working" item 2). Also still in Vercel: `PASSWORD_LOGIN=true` (unused, safe to delete) and a stale preview-only `NEXT_PUBLIC_SITE_URL` for branch `claude/project-thread-od4ct8`. Never delete the Production `NEXT_PUBLIC_SITE_URL` (Google sign-in needs it).
8. Parked by MJ: test Supabase project for `e2e/booking-flow.spec.ts`, data retention rule, off-site copy of backups, nice-to-haves 12 to 18, re-theme (blue/white/gold, see design files in the project folder), Google consent screen still shows the Supabase domain until brand verification is done.

### Not working, and why
1. Daily Insightly catch-up has not recorded a run since 29 Nov 16:52 UTC (`insightly_sync_state.last_swept_at`; no `insightly_sweep` audit row since then). Nightly backups run every day, and the sweep is in the same `vercel.json` (16:30 UTC), so the schedule itself works. The sweep stores nothing when it fails before its audit insert, so the cause is unknown. Likely cause, not verified: the run times out at the 60 s limit. It re-reads everything changed since 29 Nov (the window grows every day it fails) and makes one Insightly call per changed contact, one after another. Hobby runtime logs last only 1 hour, so the evidence is gone; check the next 16:30 UTC run (about 12:30 AM Manila) with `get_runtime_logs`, `since` 1h, route `/api/insightly/sweep`. Webhooks still work, so only misses are lost: three webhook calls failed on 7 Dec 03:38 to 03:46 UTC while the site was down (see item 2), and nothing replays them until the sweep works. A possible fix is to move `last_swept_at` forward even when work is left over, cap the contact loop, or run it in parallel.
2. The 7 Dec outage: PR 24 deployed with no Supabase URL or key, so every page failed with "Your project's URL and Key are required". Both `NEXT_PUBLIC_*` variables had been removed from the Vercel project at some point after the 1 Dec build. Fixed 11:50 AM Manila by re-adding both (Production and Preview, plain, with a "never delete" comment) and redeploying. Cause of the removal is unknown. `APP_SERVICE_ROLE_KEY` was still set; `SUPABASE_SERVICE_ROLE_KEY` is not needed.
3. Supabase connector writes (`apply_migration`, and any write via `execute_sql`) have timed out waiting for an approval prompt MJ never sees. Read-only `execute_sql` queries work. Put SQL in `/mnt/project-files/migrations/` and MJ runs it in the SQL Editor, then says "done".
4. Claude cannot sign in to the live app (Google only), so it cannot click buttons such as Check or Apply or look at signed-in pages. Pages are checked through tests, the build, the Vercel preview and runtime logs; MJ clicks. The built-in browser reaches the sign-in page only.
5. The cloud shell cannot `curl` the live site (proxy answers 403). Use the browser tools or Vercel runtime logs instead.
6. Vercel rollback through the tool was refused once by the auto-mode check until MJ approved it in chat. Ask MJ first for rollbacks, promotions and environment changes.
7. Insightly has no bulk read tool here. The cross-check reads Insightly through the app's own server key (`INSIGHTLY_API_KEY`) from the Admin > Insightly page.
8. `npx tsc --noEmit` shows one error, "Cannot find module '@/assets/raw-travel-logo.webp'", until `next build` has run once (it creates `next-env.d.ts`). It is not a real problem. `tests/db.test.ts` fails if a new table is not added to `BACKUP_TABLES` in `src/lib/backup.ts`.
9. Merging a PR to `main` deploys to production within about 2 minutes. MJ approves each merge ("merge" or "ok" in the thread). A docs-only merge also redeploys.
