# Plan Inputs (not part of the spec)

**Status (27 Nov 2026):** the plan was carried out. Where the build differs from the recommendation below, the "What was actually built" section says so.

Inputs for `plan.md`. Spec Kit keeps technology out of `spec.md`, so these live here until the plan step confirms them.

## Fixed constraints (stated by the owner)
- Hosting on Vercel for now.
- Supabase for the database.
- Sign-in with company Google accounts (`@rawtravel.com`).
- Client data stored in Sydney, Australia.

## Recommended stack (to validate in plan.md)
- Next.js (App Router) with TypeScript, deployed on Vercel.
- Supabase Postgres in the Sydney region, with Row Level Security.
- Supabase Auth with the Google provider. The Google `hd` (hosted domain) parameter is only a sign-in hint, not a security control. The `rawtravel.com` check must also run on the server and in the database (for example an auth hook that rejects other domains).
- Permissions stored as data (roles and permission tables) so FR-005 holds. Today every role can read and write all booking fields, so Row Level Security mostly enforces "signed-in company user with a role" and the Admin-only actions in FR-006.
- Change history written by database triggers, so no code path can skip it (FR-100). Append-only table, no update or delete rights for app users.
- Tailwind with shadcn/ui, TanStack Table for the list, Zod for validation shared by client and server.
- Import parsing server-side (CSV and XLSX), with the preview step stored as a draft batch until the Admin confirms.
- Vitest for unit tests, Playwright for end-to-end tests, plus a test that a non-company account and a role-less account get no data.
- Migrations kept in the repository and applied through CI.

## Constitution (proposed next step)
Spec Kit begins with a constitution. Suggested articles: simplicity (one app, one database), test-first for import and audit logic, security and audit by default, and integration-first testing against a real database. The five project documents (security rules, login rules, data rules, threat map, launch checklist) can feed it.

## What was actually built (27 Nov 2026)
- Hosting: Vercel (project raw-booking-tracker, deploys from GitHub MrMrkys/raw-booking-tracker on every push). Database: Supabase, Sydney (project id xkibzgvuwaidhlydilae). Site: https://raw-booking-tracker.vercel.app.
- Stack as recommended, with these differences: no shadcn/ui, TanStack Table or Playwright (plain Tailwind v4 components, in-memory list filtering, Vitest with PGlite). Next.js 16, React 19, zod 4, lucide-react. Dark and light themes through CSS tokens (`src/app/globals.css`, `light-dark()`).
- Style sources: code follows the ponytail repo, UI follows unslop (Damir Sokolovsky, CC BY 4.0; keep the credit).
- Tests: 84 passing (database rules in PGlite, import parser, date and list rules). No browser end-to-end tests yet.
- Migrations 0001 to 0013 are in `supabase/migrations` and applied to the live project (applied through the Supabase tools, not CI).
- Auth: Google through Supabase, domain rule enforced in the callback, a database trigger (`enforce_company_domain`) and `my_permissions()`. Admins can invite named outside addresses (for example Gmail) in Admin > Users; they are marked external. A temporary password login for demo users is still switched on (`PASSWORD_LOGIN`) and is to be removed.
- Security: HSTS, CSP, frame, referrer, permissions and cross-origin headers in `next.config.ts`; http is redirected to https in `proxy.ts`; idle sign-out 30 minutes (warning 2 minutes before) and 10 hours maximum (warning 5 minutes before), set with `SESSION_IDLE_MINUTES` and `SESSION_MAX_HOURS`; generic sign-in error; secure cookies.
- Integrations: Insightly intake (`/api/insightly`, see specs/002).

## Revisions from the 27 Nov spec merge (all `[Planned]`, none built)
- Intake: Insightly webhook is the only entry; it also updates existing bookings (field mapping and conflict precedence open, spec section 10).
- Data: booking status values change to Open, WON, LOST, Abandoned, Suspended; add Hotel reservation checklist item and supplier states (Pending confirmation, Almost complete, Complete, Cancelled); VT reference becomes optional until WON. Needs a migration and a mapping of the 236 existing bookings.
- Removal: Import (Admin > Import, parser, tests) once the owner confirms. Group trips hidden, tables kept.
- Structure: later routes get their own tables; Camino tables unchanged; the shared `bookings.destination` check is revisited then.
- Performance: benchmark the list at 5,000 synthetic bookings locally before choosing 2,000 or 5,000 as the target.
- Fixed constraints unchanged (Vercel, Supabase, Google sign-in, Sydney).

## Environment variable names (values are never kept in the repository or in these notes)
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, `APP_SERVICE_ROLE_KEY` (falls back to `SUPABASE_SERVICE_ROLE_KEY`), `INSIGHTLY_API_KEY`, `INSIGHTLY_WEBHOOK_SECRET`, optional `INSIGHTLY_API_URL`, `INSIGHTLY_CRM_URL`, `SESSION_IDLE_MINUTES`, `SESSION_MAX_HOURS`, temporary `PASSWORD_LOGIN`.
