# RAW Travel booking tracker

One internal tracker for bookings, replacing per-agent Google Sheets. Camino routes first. Spec: `specs/001-booking-tracker-camino/spec.md`.

Stack: Next.js 16 (App Router, Server Actions), Supabase (Postgres, RLS, Google sign-in), Vercel. Code style follows the ponytail repo; UI follows unslop (Damir Sokolovsky, CC BY 4.0).

## Set up

1. **Supabase**: create a project in the Sydney region. In the SQL editor run `supabase/migrations/0001_schema.sql`, then `0002_rls.sql`, then `0003_function_privileges.sql`.
2. **Google sign-in**: Google Cloud > OAuth client (web). Redirect URI: the Supabase callback URL shown under Authentication > Providers > Google. Enable the provider in Supabase with the client ID and secret. Add `https://YOUR-SITE/auth/callback` (and `http://localhost:3000/auth/callback`) to Authentication > URL Configuration > Redirect URLs.
3. **Env**: copy `.env.example` to `.env.local` and fill in the three values. Set the same in Vercel.
4. **First admin**: sign in once with your rawtravel.com account, then in the SQL editor:
   `update app_users set role = 'admin' where email = 'you@rawtravel.com';`
   After that, give everyone else a role under Users.
5. `npm install`, `npm run dev`. Checks: `npm run typecheck`, `npm test`, `npm run build`.

## Where things are

- `supabase/migrations`: schema, permissions as data, RLS, append-only history and audit.
- `src/lib`: pure rules (dates, outstanding items, filters, import parser). Covered by `tests/`.
- `src/app/(app)`: bookings, admin (users, routes, import, export).
- Domain restriction is enforced twice: a trigger on `auth.users` and the auth callback.

## Known limits (MVP)

- Not tested against a live Supabase or Google sign-in. The database rules are tested in-memory (PGlite); the pages are only build-checked.
- Group-trip import and a group-trip screen are not built. Refused sign-ins are not logged in the app.
- Import "update existing" cannot be undone; "undo" removes only newly created bookings.
- Staff initials are not mapped yet (deferred).
- The list filters in memory, fine to a few thousand bookings.
