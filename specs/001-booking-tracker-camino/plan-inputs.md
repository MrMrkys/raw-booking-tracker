# Plan Inputs (not part of the spec)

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
