# Handoff: RAW Travel Booking Tracker

Prepared 27 Nov 2026 for continuing in Claude Code. Read this first, then `specs/NOTES.md`.

## What this is
Internal booking tracker for RAW Travel (Camino routes) replacing per-agent Google Sheets. Owner is the Team Leader (@rawtravel.com, Asia/Singapore). Bookings arrive from Insightly by webhook; staff manage checklists, ops and CS follow-up here.

## Where it lives
- Live: https://raw-booking-tracker.vercel.app (Vercel team slug `mr-mrkys`, project `raw-booking-tracker`)
- Repo: `MrMrkys/raw-booking-tracker`. Push to `main` auto-deploys (about 90 s).
- Database: Supabase, Sydney, project id `xkibzgvuwaidhlydilae`. Migrations 0001 to 0016 applied live; any newer one in the repo must be applied (Supabase tools, not CI) before deploying the code that needs them.
- Live data: 236 bookings, all imported or manual (0 from Insightly yet).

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

## Next work, in suggested order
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
