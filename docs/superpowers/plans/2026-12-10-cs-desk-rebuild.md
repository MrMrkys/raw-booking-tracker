# CS Desk rebuild: implementation plan

**Spec:** `docs/superpowers/specs/2026-12-10-cs-desk-rebuild-design.md` (approved 10 Dec 2026). Built in one session on
`feat/cs-desk-rebuild`; nothing goes live without the owner's yes.

**Global constraints:** no staff, client or sheet text in tracked files; existing RAW tokens and components only; RLS uses
`(select can('...'))`; every action calls `revalidatePath`; never match by VT reference; one new dependency, `read-excel-file`.

1. **Database** (`0027_cs_desk_rebuild.sql`, `BACKUP_TABLES`, `tests/db.test.ts`): `cs_log`, `cs_triage`, `cs_work`, `cs_list`;
   triggers that log a send and undo it; `cs_daily()`, `cs_counts()`, `cs_options()`, `cs_report()`, `cs_upload()`.
2. **Upload** (`src/lib/cs-sheet.ts` parses, `cs/upload` page and actions, `tests/cs-sheet.test.ts` with made-up rows).
3. **Tabs** (`cs/page.tsx` cards; `DailyTab`, `LogTab`, `TriageTab`, `WorkTab`, `TemplatesTab`); Sent tab removed; help text.
4. **Reports** (`src/lib/cs-report.ts` pure totals, `ReportsTab`, `Charts`).
5. **Check:** tests, typecheck, build, each tab in a browser on a throwaway database copy, impeccable detector, totals against the tracker.

**Review focus:** upload twice; row edited in RAW then re-uploaded; undo after a colleague edited the log row; blank or
misspelt sheet headings; more than 1,000 rows in a list.
