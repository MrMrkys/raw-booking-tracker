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

## Update 8 Dec 2026 (later): destinations, backfill, speed

Supersedes, for these points only, older lines above: migrations 0022 and 0023 are live; live data is now 1,108 bookings; `npm test` runs 132 tests. Everything else above still stands.

### Completed work
- **Destination views (PR 28, migration 0022 live).** UK, AU, NZ, ALPS, Italy and Japan views modelled on the Camino view; Italy and Japan added to the destination list. A route's destination drives the booking's (`set_booking_destination()` trigger; `bookings_follow_route`, `complaints_follow_booking`). Owner prefix rules, no exceptions: ITD, SLO, NOL → Alps; NOS stays Alps; Japan is its own destination; POM (Madeira) → Camino. Swiss, French and Austrian codes still to come. Spec and plan: `docs/superpowers/specs|plans/2026-12-08-destination-views*`.
- **Insightly backfill (PR 29).** Admin > Insightly > Backfill card: Preview and Import. `src/lib/insightly-backfill.ts` (`backfillCandidates`, `BACKFILL_PAGE` = 500, `BACKFILL_SINCE` = 2026-06-01), `admin/insightly/backfill/actions.ts` (`scanPage`, `importBatch`, audit `via: 'backfill'`), `Backfill.tsx`. Run in full. Result: Japan 346 bookings / 498 travellers, UK 174 / 234, ALPS 102 / 201, AU 84 / 131, Italy 62 / 132, NZ 57 / 79; Camino unchanged at 283 / 622.
- **VT link limited to one destination (PR 30).** `legacyLinkAllowed()` in `src/lib/insightly.ts`; used in `insightly-sync.ts` before linking an old-sheet booking by VT reference.
- **Group passengers join their booking (PR 31).** `sameDestination()` in `insightly.ts`; `relatedBooking()` in `insightly-sync.ts` finds the booking by parent opportunity, then by a linked booking with the same VT reference, only when destination and start date match.
- **`serviceClient()` moved (PR 32)** from `src/lib/backup-run.ts` to `src/lib/supabase/service.ts`; 5 importers updated. Checked on production: Activity, Cross-check, Backups and the backup download work.
- **App speed (PR 33, migration 0023 live).** Spec and plan: `docs/superpowers/specs|plans/2026-12-08-app-speed*`.
  - `0023_rls_initplan.sql`: all 49 RLS policies call `(select can('…'))` instead of `can('…')`. Bookings read 1,626 ms → 43 ms. Test `access rules` in `tests/db.test.ts` fails on any bare `can(`.
  - `fetchBookings(sb, destination?)` in `src/lib/data.ts`; Bookings and Dashboard pass the chosen destination; the CSV export still reads all.
  - Insightly Activity: lookups run together; filter buttons switch on the page (`ActivityFilter.tsx`, `activityGroups()` in `insightly.ts`); `?show=` links still work.
  - `next.config.ts`: `experimental.staleTimes.dynamic = 30` (pages visited in the last 30 s are reused). `back()` in `bookings/actions.ts` now calls `revalidatePath('/bookings')` on save; test `every exported action clears cached pages` in `tests/logic.test.ts`.
  - Measured on production after deploy: Dashboard ~5.3 s → ~1.25 s, Bookings ~4.5 s → ~1.2–1.6 s, Client issues ~0.9–1.1 s, Tasks ~0.6 s, revisit within 30 s 0.03–0.06 s. No runtime errors.
- **Knowledge graph.** `graphify-out/` (graph.html, GRAPH_REPORT.md, graph.json) built for the repo; not committed and not in `.gitignore`.

### Errors encountered
1. **Build: server-action file exported a constant** (PR 29 work). A `'use server'` file may export only async functions; the page-size constant broke it.
2. **Build: client component imported `src/lib/destination.ts`**, which uses `next/headers` (cookies), not allowed in client code.
3. **Wrong bookings overwritten during the first backfill import.** Two Camino old-sheet bookings were linked by VT reference to UK and NZ opportunities and overwritten: `eb870da8…` (A37182, POC1TM, Edney) and `3ceae66c…` (A37190, POC118, Sortino and Raco).
4. **Restore of those two bookings failed** on the generated column `net_price_pp` (a generated column cannot be written).
5. **Group passengers became separate bookings** instead of joining their group's booking (the group join only looked 24 h back by `groupKey`).
6. **"Unchanged" results in the backfill re-run** for opportunities already linked.
7. **Merge of PR 31 blocked** by the permission check until the owner approved in chat.
8. **Slow pages**: Dashboard ~5.3 s, Bookings ~4.5 s, other pages 1–2 s per click.
9. **Review finding (PR 33):** nine booking actions (`setChecklist`, `addTraveller`, `updateTraveller`, `setLead`, `removeTraveller`, `addNote`, `addLog`, `addAddon`, `confirmAddon`) ended with `redirect()` only, so with page reuse the list could show old data for up to 30 s after a save.
10. **Tooling:** `IndexError: list index out of range` when labelling graph communities (62 labels for 63 groups); `gh not found` when opening PRs; `bind_pr` refused ("MrMrkys/raw-booking-tracker is not a repository this session works in"); local `next dev` redirects to `/login` (Google only), so pages could not be checked locally; browser scripts were cut off when a link changed the page; a hook ("Fact-Forcing Gate") asked for facts before some shell commands.

### Fixes applied
1. Moved the constant into the library as `BACKFILL_PAGE` (`src/lib/insightly-backfill.ts`).
2. The destination label is computed on the server in `scanPage()` and passed to the client.
3. Cause: the legacy VT-reference link did not check destination. Stopped the run; restored both bookings from `change_history` in reverse order; reset `insightly_values` to `'{}'`; deleted the "linked by VT reference" notes. Code fix PR 30 (`legacyLinkAllowed`). Checked that no other Camino booking was changed by Insightly.
4. Restored again, skipping generated columns.
5. Cause: no lookup by parent opportunity or shared VT reference. Fix PR 31 (`relatedBooking`, `sameDestination`), then re-ran the backfill.
6. Cause: the linked-id select returns at most 1,000 rows, so some linked ids were missed and re-synced; the result is "unchanged", nothing written. Not fixed (see Pending).
7. Merged after the owner said yes.
8. Causes, measured: (a) `can()` is `SECURITY DEFINER` with a fixed `search_path`, so it ran once per row (about 9,000 calls per Bookings load); (b) Bookings and Dashboard read all destinations; (c) Activity ran lookups one after another and reloaded for each filter; (d) no reuse between clicks. Fixed in PR 33 as listed above.
9. Cause: in Next 16.4.6 a redirect does not clear the client page cache; only `revalidatePath`/`revalidateTag`/a cookie change does. Fix: `revalidatePath('/bookings')` in `back()` plus a test over every exported action.
10. Added the missing label; opened and merged PRs in the browser pane; checked signed-in pages on production after each merge; measured with scripts that survive page changes; gave the hook its facts. Note: this session `apply_migration` worked for 0022 and 0023 (contrast "Not working" item 3).

### Pending items (whole project)
- **From "Status at 8 Dec 2026" above, still open:** daily catch-up not running (Activity on production still shows "Last daily catch-up: Not run yet"); 142 "Passenger count is blank" notes and flags; 12 held bookings; 88 old-sheet bookings with no Insightly link; VT references kept as is; remove temporary Insightly views, cross-check code and table when MJ says; find who removed the Vercel Supabase variables, delete `PASSWORD_LOGIN` and the stale preview `NEXT_PUBLIC_SITE_URL`; parked items (test Supabase project, retention rule, off-site backups, nice-to-haves 12 to 18, re-theme, Google consent screen).
- **1,000-row limit** in the daily catch-up (`src/app/api/insightly/sweep/route.ts`) and the backfill's linked-id selects: a linked opportunity that turns LOST may be ignored. Fix offered, owner has not answered.
- **63 opportunities skipped as "duplicate"** because of VT-reference clashes. Owner: Insightly's VT references are dummy values, the tracker is the source of truth; leave unresolved, do not fix, flag or validate until the owner maps the correct references.
- **Swiss, French and Austrian trip codes** to be supplied by the owner, then added to the prefix mapping.
- **Not checked live:** a real save (for example a checklist tick) followed by going back to Bookings, to confirm the change shows at once. Covered by the new test only.
- **Bookings at ~1.2–1.6 s** is above the 1 s target; the rest is mostly the fixed cost per click, including the two sign-in checks kept for the session limits (~50–100 ms).
- **Reviewer's minor findings (PR 33), not fixed:** Activity filter stays selected when the Activity card is clicked again (fix: `key={show}`); "Nothing here yet." row loses its stacked style on phones; migration 0023 nests the wrapper if run twice (already applied, safe); the policy test would accept a correlated `(select can(col) …)`; filter buttons use `aria-current` instead of `aria-pressed`.
- **Accepted trade-off:** another person's change, or an Insightly update, can take up to 30 s to show on a page you revisit.
- **Housekeeping:** `graphify-out/` and `.design-preview/` are untracked; add to `.gitignore` or commit.
- **Run End dates fill after 0024 + deploy** (see "9 Dec 2026: Trip end date" below).

## 9 Dec 2026: Trip end date (branch feat/booking-end-date)

- **What was added.** Column `bookings.trip_end_date` (migration 0024), filled from Insightly `OPPORTUNITY_FIELD_24` (Return / End date). It is the last day of the walk. It shows on the booking page, and the Insightly webhook and the daily sweep keep it in step. Trip length = end − start + 1 days, via `tripDays` in `src/lib/dates.ts`.
- **Rollout, in this order.**
  1. Apply `supabase/migrations/0024_trip_end_date.sql` in the Supabase SQL editor **before merging to `main`** (`main` deploys itself). Without it every booking save, every booking Insightly creates and every sync update with an end date fails. The migration is safe to run twice.
  2. Merge to `main` (deploys).
  3. Straight after the deploy: Admin > Insightly > End dates, run "Check (dry run)", review the counts, then run "Fill end dates". Do it at once: sync updates that arrive in between post their standing checks again.
- **Rules.** A blank end date in Insightly never clears the tracker's end date. The app never writes to Insightly. An Insightly end date before the trip start (the start the booking will have after the update) is not copied and is flagged; a new start after the stored end date is flagged too. Staff who cannot edit Insightly fields are not blocked by a date rule between two Insightly fields (for example end before start); admins still are.
- **End dates fill.** Uses the booking's own opportunity, else the lead traveller's. A lead traveller's opportunity is used only when its start date matches the tracker's ("start date differs in Insightly" otherwise; nothing written). An "end before start" flag is added once per booking, not again on a re-run. Limitation: an end date filled from a lead traveller's opportunity is not kept in step by the sync afterwards (the sync follows the booking's own opportunity only).

## 10 Dec 2026: CS desk, step 1 (branch feat/cs-desk)

- **What was built.** A CS desk page (`/cs`) with Today, Overdue, Sent and Templates tabs. It lists the welcome letter due on a trip's first day and the thank you due on its last day (Friday also shows the weekend). View message fills in the client's name and the agent's, and highlights what is left to fill in by hand. RAW does not send anything: staff copy the letter and send it themselves, then Mark sent (with Undo), or Do not send with a reason. The Sent tab holds replies and one-off notices. Templates are edited by admins only. Each booking has a read-only Messages tab. Help topic `cs` and a help link beside the page title. Tables `cs_messages` and `cs_templates` and the `cs_due` function come from migration `0026_cs_desk.sql`. The old `bookings.welcome_letter_sent` flag is a different thing and is not used by the desk.
- **Release order. Each step needs the owner's yes first. The code must not go live before 0026, or the CS desk and the booking page's Messages tab fail.**
  1. Run `supabase/migrations/0026_cs_desk.sql` on the live database (Supabase SQL editor).
  2. Run the template letters seed.
  3. Push and merge to `main` (deploys itself). Push the branch only as a single squashed commit: earlier local commits on `feat/cs-desk` hold real staff names as test examples, and the repository is public, so the history must not be pushed.
  4. Right after the deploy, take an Admin backup. Restoring an older backup removes the CS permissions and records.
- **Template letters file.** `supabase/seeds/cs_templates.sql` exists only on the owner's Mac and is git-ignored on purpose: the GitHub repository is public and the letters contain phone numbers. Do not commit it, and keep real names, phone numbers and emails out of every tracked file.
- **Letters that do not exist yet.** Australia (first trip 9 Jan), Italy, ALPS, Madeira, Japan (JPE and JPD trips), and New Zealand trips other than Queen Charlotte and Abel Tasman. Until a letter exists the row says "No template" and Mark sent still works.
- **Left to do.** Steps 2 and 3 of the design (`docs/superpowers/specs/2026-12-10-cs-desk-design.md`): hotel-night upload and recommendations (before 22 Mar, the first Camino start), then Log work, work-log upload and Reports. The Google Sheet stays in use for 2026 trips. After release, check on production as the owner: CS sees the desk and sales does not, an Australia trip shows "No template", mark one sent and Undo it, and look at it at phone width in light and dark.

## 10 Dec 2026: CS desk rebuild (branch feat/cs-desk-rebuild)

- **What was built.** The CS desk now has six filter cards: Daily tasks, Notification log, Triage, Daily productivity, Templates and Reports, plus an admin-only Upload sheet page. Tables `cs_list`, `cs_log`, `cs_triage` and `cs_work` come from migration `0027_cs_desk_rebuild.sql`. Spec: `docs/superpowers/specs/2026-12-10-cs-desk-rebuild-design.md`.
- **To go live, in order.** Run migration 0027, merge to `main` (deploys itself), then an admin uploads the tracker spreadsheet. The spreadsheet is never committed.
- **Uploading again.** Any row edited in RAW, including one marked done and then undone, no longer takes changes from the sheet.

### Importing the CS tracker from the folder

- **Once:** run migration `0028_cs_import.sql`, then put the service key in `.env.import` (git-ignored, and not read by the app): `NEXT_PUBLIC_SUPABASE_URL` and `APP_SERVICE_ROLE_KEY`.
- **Each time:** `npm run cs:import` reads every `.xlsx` in `../booking-tracker/CS Tracker`, oldest first. Add `-- --preview` to save nothing, or `-- "/another/folder"` to read elsewhere.
- It shares `src/lib/cs-import.ts` with the Upload sheet page, so both follow the same rules. It runs on the owner's Mac only: the live app cannot see that folder, and the spreadsheet must not go in this public repository.
