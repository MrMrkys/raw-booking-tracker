# Plan: Booking tracker (Camino MVP)

Inputs: `spec.md`, `plan-inputs.md`, `.specify/memory/constitution.md`.

## Architecture
- Next.js 16 on Vercel; server components read through the user's Supabase session so RLS applies to every query. Server Actions write; each calls `requirePerm()` first.
- Supabase (Sydney): Postgres, Auth (Google). `proxy.ts` refreshes the session and redirects signed-out visitors. Authorisation is data: `role_permissions` read by `can()`.
- History and audit by triggers (`log_changes`, `audit_user_change`, `log_event`). Notes and logs have no update or delete.
- Concurrency: forms carry the expected `updated_at`; the update fails if it changed.
- Import: pure parser (`src/lib/import`), preview with no writes, commit in chunks tagged with an `import_batches` id for undo.

## Deviations from plan-inputs.md
- No shadcn/ui, TanStack Table or Playwright: plain Tailwind components and in-memory filtering keep it small. Revisit past ~5,000 bookings.
- Tests: Vitest with PGlite (database rules) and unit tests; no browser E2E yet.

## Risks
- Untested against live Supabase/Google; first deploy needs the README steps and a smoke test.
- Import commit trusts the previewed payload (admin only, DB constraints still apply).
