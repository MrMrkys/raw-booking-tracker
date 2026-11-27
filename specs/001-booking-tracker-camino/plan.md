# Plan: Booking tracker (Camino MVP)

**Status (27 Nov 2026):** built and live. This plan has not been rewritten for the upcoming revision; see `specs/NOTES.md` for what is next.

Inputs: `spec.md`, `plan-inputs.md`, `.specify/memory/constitution.md`.

## Architecture
- Next.js 16 on Vercel; server components read through the user's Supabase session so RLS applies to every query. Server Actions write; each calls `requirePerm()` first.
- Supabase (Sydney): Postgres, Auth (Google). `proxy.ts` refreshes the session and redirects signed-out visitors. Authorisation is data: `role_permissions` read by `can()`.
- History and audit by triggers (`log_changes`, `audit_user_change`, `log_event`). Notes and logs have no update or delete.
- Concurrency: forms carry the expected `updated_at`; the update fails if it changed.
- Import: pure parser (`src/lib/import`), preview with no writes, commit in chunks tagged with an `import_batches` id for undo.

## Deviations from plan-inputs.md
- No shadcn/ui, TanStack Table or Playwright: plain Tailwind components and in-memory filtering keep it small. Revisit past ~5,000 bookings.
- Tests: Vitest with PGlite (database rules) and unit tests. Playwright browser tests in `e2e/`: the public pages and locked doors run against a local build with no database; the booking flow (create, checklist, note, find, delete) runs only against a test database with `E2E_BASE_URL`, `E2E_EMAIL` and `E2E_PASSWORD`, and never against production.

## Risks
- ~~Untested against live Supabase/Google~~ Now live and used for testing; browser end-to-end tests are still missing.
- Integration-managed Supabase variables in Vercel point at an old project; the app reads `APP_SERVICE_ROLE_KEY` first to avoid this.
- Margins are visible to everyone who can see a booking (A7); revisit before launch.
- Import commit trusts the previewed payload (admin only, DB constraints still apply).

## Added since this plan (27 Nov 2026)
- Pop-up editing (`Modal`), auto-fading saved messages (`Toaster`), icon actions (`IconActions`), collapsible hover sidebar, destination session (`dest` cookie, picker and switcher).
- Complaints, bulletin, tasks and dashboard pages (spec 003). Users: add, invite, change role, set inactive, delete (`delete_user` function).
- Security hardening: headers, HTTPS, session limits, generic sign-in error, locked-down function grants (migration 0011).
- Insightly intake (spec 002).
