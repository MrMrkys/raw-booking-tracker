# CS desk (design, approved 10 Dec 2026)

Approved by the owner 10 Dec 2026. Items marked **(call)** were the designer's choices, approved with it.

## Why
CS works from a Google Sheet app ("PUSH NOTIF TRACKER") beside RAW. The owner wants the two to become one system that
looks and works like RAW. Today the sheet's lists are extracted by hand, overdue sends are hidden (65 Welcome and 256
Thank You rows past their date have no status), and one send is recorded in up to three places.

The owner has not said what prompted this now; success below is our reading **(call)**.

## Success
- CS opens one page, sees what is due, and records each send once.
- From 9 Jan 2027 (the first trip in RAW) nobody extracts Welcome or Thank You lists.
- Reports come from that same record.

## Decided by the owner
- Option B: one CS desk.
- It mimics RAW and works with the existing system. `styles.html` is the design reference.
- A planned feature is uploading monthly .xlsx extraction reports.

## Approaches
- **A. Copy the tracker's tabs.** Nothing to relearn; keeps two issue lists, two task lists and double logging.
- **B. One CS desk (chosen).** One list, one click, overdue first. Most new work; one new page to learn.
- **C. No new page (spread over Tasks, Dashboard, Booking).** Fewest screens; Tasks shows one destination at a time and
  hundreds of sends a month would bury real tasks.

## Goals / non-goals / anti-goals
- **Goals:** Today, Overdue, Sent, Templates, Reports; Messages on the booking page; report upload.
- **Non-goals:** sending messages from RAW (staff still copy and send); importing 2026 history (the sheet stays as the
  archive); creating bookings from an upload; writing to Insightly; phone or email alerts.
- **Anti-goals:** asking staff to record the same thing twice; ranking people by tasks logged; a second issues list;
  matching anything by VT reference.

## Screens

Sidebar: **CS desk**, after Tasks, route `/cs`. Opens on All Routes, because CS works across routes in one day. The
destination menu filters this page only and does not change the destination cookie **(call)**.

### Today / Overdue / Sent
```
CS desk                                  [All Routes v]  [Upload report] [+ Log work]
[ Today 14 ] [ Overdue 6 ] [ Sent ] [ Templates ] [ Reports ]        (pill tabs, ?tab=)
---------------------------------------------------------------------------------
Due     Client        Destination  Message                Booking    Actions
9 Jan   Jane Example  NZ           Welcome                NZS5QC..   [View message] [Mark sent] (edit)
9 Jan   Sam Example   Camino       Pamplona + Zubiri tip  ESC1TM..   [View message] [Mark sent] (edit)
```
- Today is today's items; on Friday it adds Saturday and Sunday (as the sheet does). Manila date, `manilaToday()`.
- Overdue is everything due before today and neither sent nor skipped, oldest first, with days late in `chip-warn`.
- **View message** opens a pop-up: template filled with the client's first name and the staff member's name, unfilled
  [placeholders] highlighted, Copy for subject and body, Mark sent.
- **Mark sent** records the signed-in person and the time. A toast offers Undo.
- **Edit** pop-up: Sent / Do not send (reason required) / back to To do; the client's reply. "Do not send" may apply to
  the whole booking (group bookings were 113 of 288 Welcome rows).
- Sent: search, period, type, person, replied or not; paged by 50.
- Phones: rows become stacked cards, as other RAW lists do.

| State | Shown |
|---|---|
| Nothing due | "Nothing due today." plus the next due date; link to Overdue if it is not 0 |
| No matching template | Row stays; "No template" chip; Mark sent still works |
| Someone already sent it | "Already sent by NAME at TIME"; the list refreshes; nothing is duplicated |
| No client name or end date | Not listed; a line above the list says how many bookings have no end date, linking to them |
| No access | CS desk is absent from the sidebar; the address shows the usual no-access page |

### Booking page
A **Messages** tab: what was sent, by whom, when, and any reply. Read-only; actions stay on the CS desk.

### Templates
Searchable list, Copy on each. Letters match by trip-code prefix (JPK, ESC...); town recommendations match by town name
after removing accents, "de/la/..." and Saint/St/San. Admins add and edit; everyone else reads.

### Reports
Period: This month / Last month / All time, plus destination.
- Four numbers: due today, overdue, sent, replied (count and share of sent).
- Two charts: sent over time by message type; work by person (messages sent, work logged, tasks completed).
- Dropped from the sheet, on purpose: % completed (2,695 of 2,700 are Done), most tasks logged, hour of day, weekday.

### Log work
Pop-up: what, type (picked, not guessed from words), notes, date (today). For work RAW cannot see: meetings, research,
app content. Unfinished work is a Task, so the log has no status **(call)**. Sends are never logged here.

### Triage
No new page. A problem on a booking goes to Client issues; anything else to Tasks, which has the same four priorities.
All 27 sheet rows are resolved, so nothing is moved.

## Look
RAW's existing parts only; no new colours, fonts or dependencies for looks. From `styles.html` come density, counts and
status labels **(call: the file's own blue, white cards and system font would not match RAW)**.

| styles.html | RAW |
|---|---|
| `.top-item` with count | pill tabs as on Tasks, `chip` count |
| `.kpi`, `.mega-item` | `tile` / `dash-card` |
| `.pill-done` / `-awaiting` / `-skip` | `chip-ok` / `chip-warn` / `chip` |
| `.filter-grid` | `ListToolbar`, `FilterGrid` |
| Bootstrap modal | `Modal` |
| Google Charts | inline SVG/CSS bars using `--accent`, `--accent-mid`, `--accent-low` (the CSP blocks Google's script) |

## Data (migration 0026)
Due items are worked out, never stored, the way Overdue already is on Tasks.

- Welcome: one per traveller on a WON booking, due on `trip_start_date`.
- Thank you: same, due on `trip_end_date`. 80 WON bookings have no end date today.
- Recommendation: one per uploaded hotel night with a matching town template, due on the night. Back-to-back nights for
  one client pair up (1+2, 3+4) and are sent once.
- An item leaves the list when a matching `cs_messages` row exists. Moving a trip date moves unsent items only.

| Table | Main columns |
|---|---|
| `cs_messages` | kind (welcome, thanks, recommendation, other), type text, state (sent, skipped), reason, booking_id, traveller_id, stay_id (each nullable, on delete set null), client_name and destination (copied at the time), message_date, done_by, done_at, reply |
| `cs_stays` | supplier_ref, trip_code, surname, first_name, town, town_key, supplier, night, booking_id (nullable), upload_id |
| `cs_templates` | kind, name, codes[], route, town, town_key, variant, subject, body, active |
| `cs_work` | person_id, work_date, task, type, notes, upload_id (nullable) |
| `cs_uploads` | file_name, report, counts, uploaded_by, uploaded_at |

- Unique: (traveller_id, kind) for welcome and thanks; stay_id for recommendation. Two people clicking at once get one row.
- Undo deletes the row; insert, update and delete are audited.
- "Other" covers one-off notices (weather, closures, rewards), added with **+ Add message** on Sent. No booking needed.
- The trip-start welcome is separate from `bookings.welcome_letter_sent`, which is set on 233 Camino bookings that have
  not started and looks like the earlier sales letter. The CS desk neither reads nor writes it **(call)**.

Permissions: `cs.desk` for roles cs and admin (read and write); `cs.manage` for admin (templates, upload).
`cs_messages` can also be read with `bookings.read`, for the booking page. RLS on all five, always `(select can('...'))`.

Builder notes: add the five tables to `BACKUP_TABLES`; query due items by date, because a select returns at most 1,000
rows and there are 1,868 WON travellers; every action calls `revalidatePath`; `'use server'` files export only async
functions; Next 16 docs are in `node_modules/next/dist/docs/`.

## Upload
Admins only. Choose the report, pick the file, see a preview (new, changed, already there, unmatched, unreadable), confirm.
- Two reports: **Hotel nights** (the columns of today's Camino tab) and **Work log** (Task, Status, Notes/Remarks, Created
  by, Created time). Other tools' files need a sample before they can be added.
- Re-uploading is safe: hotel nights match on reference + night + town + supplier, which also collapses the sheet's 215
  "Duplicate" rows; work matches on person + time + task. It never changes a sent, skipped or reply record.
- A changed or cancelled hotel shows as unmatched old nights in the preview, with a tick to remove the unsent ones.
- Hotel nights link to a booking by trip code + surname when exactly one fits, otherwise stay unlinked. Never by VT reference.
- People in a work log match by name; an unknown name is listed in the preview and skipped until corrected.
- Adds `read-excel-file`, as the old importer used (the live config still names it; the 10 MB limit is already set). The
  file is parsed and discarded.
- Owner removed booking import on 27 Nov. This is not that: it never creates or edits a booking.

## Order of work
1. **Before 9 Jan:** Today, Overdue, Sent, Templates, Messages tab, Mark sent. The sheet stays on for 2026 trips.
2. **Before 22 Mar** (first Camino start): hotel-night upload and recommendations.
3. **Then:** Log work, work-log upload, Reports. Productivity stays in the sheet until this ships.

Each step ships on its own. Migrations go live before the deploy that needs them.

## Tests
Due dates (Friday, month end, moved trip, no end date); one send per traveller under two clicks; town matching and night
pairing against the sheet's examples; re-upload changes nothing; RLS per role; the existing backup and revalidate tests.

## Open for the owner
1. Who may see work by person? The sheet shows everyone everything, so this design does the same until told otherwise.
