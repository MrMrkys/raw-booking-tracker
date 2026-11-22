# Constitution: RAW Travel booking tracker

1. **Data is never silently lost.** Imports keep every source value (notes or `legacy`). History and audit rows are append-only.
2. **Rules live in the database.** Domain restriction, permissions (as data) and RLS are enforced in Postgres; the app checks again but is never the only gate.
3. **Plain and small.** Fewest dependencies and moving parts that meet the spec. Add one only when it removes real work. Mark deliberate shortcuts with a `shortcut:` comment.
4. **Tested where it matters.** Pure rules and database policies have tests; each user-facing rule traces to a spec FR.
5. **Calm interface.** Flat, graphite and one amber accent, readable at a glance, keyboard and screen-reader usable.
6. **Honest reporting.** What was not tested or not built is stated, not implied.
