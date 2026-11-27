# RAW Travel booking tracker

One internal tracker for bookings, replacing per-agent Google Sheets. Camino routes first. Specs: `specs/001-booking-tracker-camino/spec.md` (main), `specs/002-insightly-intake`, `specs/003-issues-board-tasks`. Project status, decisions and open items: `specs/NOTES.md`. Live at https://raw-booking-tracker.vercel.app.

Stack: Next.js 16 (App Router, Server Actions), Supabase (Postgres, RLS, Google sign-in), Vercel. Code style follows the ponytail repo; UI follows unslop (Damir Sokolovsky, CC BY 4.0).

## Set up

1. **Supabase**: create a project in the Sydney region. In the SQL editor run `supabase/migrations/0001_schema.sql`, then every later file in order (`0002` to `0013`).
2. **Google sign-in**: Google Cloud > OAuth client (web). Redirect URI: the Supabase callback URL shown under Authentication > Providers > Google. Enable the provider in Supabase with the client ID and secret. Add `https://YOUR-SITE/auth/callback` (and `http://localhost:3000/auth/callback`) to Authentication > URL Configuration > Redirect URLs.
3. **Env**: copy `.env.example` to `.env.local` and fill in the values. Set the same in Vercel.
4. **First admin**: sign in once with your rawtravel.com account, then in the SQL editor:
   `update app_users set role = 'admin' where email = 'you@rawtravel.com';`
   After that, give everyone else a role under Users.
5. `npm install`, `npm run dev`. Checks: `npm run typecheck`, `npm test`, `npm run build`.

## Where things are

- `supabase/migrations`: schema, permissions as data, RLS, append-only history and audit.
- `src/lib`: pure rules (dates, outstanding items, filters, import parser). Covered by `tests/`.
- `src/app/(app)`: bookings, admin (users, routes, export; import is being removed, see specs/NOTES.md).
- Domain restriction is enforced twice: a trigger on `auth.users` and the auth callback.

## Known limits
- Live on Vercel and Supabase (Sydney) and in testing. Database rules are tested in-memory (PGlite); there are no browser end-to-end tests yet.
- Not built yet: group-trip screen (later phase), bulk reassign, refused sign-in logging, backups plan, initials mapping. Full list in `specs/NOTES.md`.
- Import is removed from scope (bookings come from Insightly); the code stays until confirmed.
- The list filters in memory, fine to a few thousand bookings.
- Never put secrets in the repository. Vercel variable names are listed in `specs/NOTES.md`.
