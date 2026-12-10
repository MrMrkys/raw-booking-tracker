# CS Desk rebuild (design, awaiting approval, 10 Dec 2026)

Items marked **(call)** are the designer's choices. Names of staff and clients are left out because this repository is public.

## Why
The owner's Apps Script tracker is what CS knows. The CS Desk shipped on 10 Dec works differently and looks empty,
because RAW's trips start on 9 Jan 2027. The owner wants the tracker's behaviour inside the CS Desk, with its logs.

**Success:** CS does the whole day's work in RAW the way it does in the tracker, and the sheet can be retired.

## Approaches
- **A. Full rebuild (chosen by the owner).** Imported rows work like new ones; the CS Desk replaces the sheet.
- **B. History only.** Imported rows can be viewed but not edited. Less work, but it would not behave like the tracker.

This reverses four choices in `2026-12-10-cs-desk-design.md`: no 2026 import, no copy of the tracker's tabs, no Triage
page, fewer reports. Where the two differ, this document wins. `cs_stays` and `cs_uploads` there are dropped.

## Goals, non-goals, anti-goals
- **Goals:** six tabs as filter cards; the sheet's rows imported; every add and edit the tracker allows.
- **Non-goals:** sending messages from RAW; alerts; deleting rows (the tracker cannot either); creating or editing
  bookings; writing to Insightly.
- **Anti-goals:** recording one send twice by hand; matching by VT reference; a page that opens on charts instead of work.

## Screens
```
CS desk                                                              [Upload sheet] (admins)
+------------+ +------------+ +------------+ +------------+ +------------+ +------------+
| Daily tasks| | Notif. log | | Triage     | | Daily prod.| | Templates  | | Reports    |
| 14 to do   | | 1,289 sent | | 0 open     | | 5 not done | | 56         | | This month |
+------------+ +------------+ +------------+ +------------+ +------------+ +------------+
[ Welcome 6 ] [ Thank you 5 ] [ Camino 3 ]      [ Today | Overdue 2 | All dates ]
[ All routes ] [ Japan 4 ] [ Camino 5 ] ...
-----------------------------------------------------------------------------------------
Date   Client   Tour   Route   Status   By          [View message] [Mark done] (edit)
```
Cards are links that set `?tab=`. They are 6 across on a desktop, 3 on a tablet and 2 on a phone. The second level is
small pills, never more cards. It opens on Daily tasks. A count that fails to load says so and is never shown as 0.

| Tab | Filters | What staff can do |
|---|---|---|
| **Daily tasks** | Welcome / Thank you / Camino; Today, Overdue, All dates; route; search, status, person, dates | View message, Copy, Mark done, Undo; edit status (To do, Done, Do not send, Duplicate), reference and notes |
| **Notification log** | Search, dates, person, route, type, replied or not | Add one or several references at once (one per line); edit any field; record a reply |
| **Triage** | Search, dates, Open / Resolved, priority 1 to 4, route, assigned to, assigned by | Add, edit, **Mark as resolved today**. A resolution means resolved. Open first, by priority then age |
| **Daily productivity** | A pill per staff member with a count; search, dates, status, type | Add, edit. Statuses: Done, In progress, Not started. Unfinished first |
| **Templates** | General / Recommendation; route; search | Copy; admins add and edit (as now) |
| **Reports** | Notifications / Triage / Welcome & Thank you / Productivity; This month, Last month, All time, From-To; person; route | Read |

Rules carried over:
- On Friday, Today includes Saturday and Sunday. Dates are Manila dates.
- The signed-in person replaces "Working as".
- **Mark done** also adds a Daily productivity row, plus a Notification log row for Welcome and Camino. Thank you adds no
  log row. The database does this in one step, and **Undo** removes all of it.
- Camino: a row is to send when its town has a template. Back-to-back nights for one reference pair up (1+2, 3+4) and
  are labelled "Send with". Marking one done turns its exact repeats into Duplicates.
- Task type is guessed from the task's words, using the tracker's rules.
- Welcome and Thank You combine the sheet's rows and RAW's `cs_due` in one list. Their dates do not overlap (the sheet
  ends 31 Dec 2026).

The Sent tab becomes the Notification log. Its "Do not send" rows move to Daily tasks, All dates, where they can be put
back. The route pills replace the destination menu **(call)**.

### States
| State | Shown |
|---|---|
| Nothing due | "Nothing due today." with the next date and a link to Overdue |
| No match for the filters | "Nothing matches." with Clear filters |
| No matching letter | "No template" label; Mark done still works |
| Someone did it first | "Already sent by NAME at TIME"; nothing is duplicated |
| Not recorded | Grey label, not counted as overdue |
| No access | The usual no-access page |

## Reports
Same numbers and charts as the tracker, in RAW's style, with no chart library: two small parts (columns over time,
horizontal bars) drawn in CSS/SVG with existing colours, each with its values readable as text. Donuts become bars **(call)**.

| Report | Numbers | Charts |
|---|---|---|
| Notifications | Sent, unique bookings, average per active day, replies, top type | Over time, type mix, by person, by route, reply rate by type, weekday |
| Triage | Escalated, open, resolved, priority 1, oldest open | Over time, by route, by priority, by assignee |
| Welcome & Thank you | Clients, sent, to do, do not send, most sent by | Sent and to do per day, status mix, by person, by route |
| Productivity | Logged, completed, not done, average per day, most logged | Over time, by person, types, types by person, hour of day, weekday |

"Not recorded" is its own status and is left out of "to do". Totals come from database functions, because one query
returns at most 1,000 rows.

## Data (migration 0027)
| Table | Holds |
|---|---|
| `cs_log` | sent_on, reference, person, route, type, response, message_id, list_id |
| `cs_triage` | raised_on, reference, priority (1 to 4 or none), issue, route, assigned_by, assigned_to, resolution |
| `cs_work` | logged_at, person, task, type, status, notes, message_id, list_id |
| `cs_list` | kind (welcome, thanks, camino), due, client, tour, code, route, reference, town, supplier, person, status, notes |

- Each also has `source_key` (unique, only on sheet rows) and `edited_at` (set when someone changes it in RAW).
- `message_id` and `list_id` point at the send that created a row and delete with it, which is how Undo works.
- `person` is text. New rows take the signed-in display name; the upload preview lets an admin match each sheet name to
  a RAW user once, or keep it as written.
- Read and write: `cs.desk`. Upload: `cs.manage`. RLS on all four, `(select can('...'))`, no anon access.
- Changes by people are audited; the upload writes one audit line, not thousands.
- All four join `BACKUP_TABLES`.

## Upload sheet (how the data gets in)
Admins pick the .xlsx, see a preview, and confirm. It handles first import, the fresh export at switchover, and new
Camino nights later. The sheet is too large to load by hand, and its contents must never be committed here.

- Preview per tab: new, changed, unchanged, unreadable, and names to match. Nothing is saved until Confirm, which is all
  or nothing.
- Uploading again is safe: new rows are added, sheet rows nobody touched in RAW are updated, rows edited in RAW are left
  alone, and nothing is deleted.
- Expected from today's file: 1,289 log, 27 triage, 2,700 tasks, 288 welcome, 362 thank you, 1,730 Camino. Templates are
  already loaded and are skipped.
- A past Welcome, Thank You or Camino row with no outcome becomes "Not recorded".
- Triage dates without a year take the year of the other dates. The legend beside the Triage table is skipped.
- Status spellings fold together: "DONE" and "Done | Welcome Letter" are Done; anything with "Group" is Do not send.
- Adds `read-excel-file`, which reads the file on the server; the file is then discarded.

## Order of work
1. Migration, upload and preview.
2. Daily tasks, Notification log, Triage, Daily productivity, Templates.
3. Reports.
4. Migration live, then deploy, then the owner uploads the file. The team stops using the sheet after a final upload.

## Critique of this plan (ECC and impeccable checklists)
| Concern | Change made |
|---|---|
| The tracker opens on charts; CS's first question is "what do I send?" | Opens on Daily tasks; Reports is last |
| Cards above more cards push the list off the screen | Second level is pills |
| 321 past rows would bury Overdue | "Not recorded" |
| 20-odd charts on one page is a wall | One report at a time; two chart shapes |
| Colour alone for status | Every label has words |
| Two records per send can drift | One database step writes them, Undo removes them |

## Tests
Upload twice changes nothing; a row edited in RAW survives an upload; Mark done and Undo write and remove the right rows
for each kind; two people clicking at once; Friday; Camino pairs and repeats; triage order; report totals against the
tracker's; access per role; the existing backup and revalidate tests. Then look at every tab in light and dark, phone and
desktop, and run the impeccable detector.
