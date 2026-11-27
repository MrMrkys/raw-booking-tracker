# Review: new specs.md (27 Nov, "MVP approved") vs current spec.md

Prepared 27 Nov 2026. Merged on 27 Nov (see the Decisions section at the end). Original review kept below. Each item that needs an owner decision has a number (D1, D2, ...) with my recommendation, so you can reply with "D1 yes, D2 no" and so on. "Current" means `specs/001-booking-tracker-camino/spec.md` and the app as built.

## How the two files relate
The new file was written from the **22 Nov first draft**, not from the clarified current spec. It adds the 27 Nov approval, Insightly sync, supplier-service tracking, CS naming and several resolved questions. It also **drops or reverts** things the current spec and the app already have (see D8 to D11). Most of the differences are therefore either "new work to plan" or "omissions to confirm".

## A. Already agrees (no decision needed)
- Margins visible to all roles; agents view and edit each other's bookings; discount is per person; margin is a percentage.
- Session rules table (30 minutes idle, 2-minute warning, 10 hours maximum, 5-minute warning) matches the app exactly.
- Generic sign-in error for refused accounts. "Manila / PI" is now "CS Team" in the app too.
- Any signed-in user with a role can create a booking manually (all roles have write access).
- Duplicate protection on Insightly retries: built (the Insightly opportunity number is unique on bookings and repeat calls are ignored; no automated test covers it yet).
- Still open in **both**: "Needs attention" lead times (A6), backup recovery targets, privacy regimes, companion documents.

## B. Decisions needed

| # | Topic | New spec says | Current spec / app | Recommendation |
|---|---|---|---|---|
| D1 | Booking status | Open, WON, LOST, Abandoned, Suspended (Insightly's Current State), FR-014 | Active, Completed, Cancelled. Insightly state is not stored | Keep our status and **add** a read-only "Insightly state" field. Cancelled and Completed have no equivalent in the new list, and the new FR-016 and edge cases still talk about cancelling |
| D2 | Insightly sync scope | Create **and update** when the opportunity changes (FR-018); fields beyond state, created date and PAX "in a separate spec" | Create only, one-way (spec 002 FR-I1). Maps far more than three fields (trip code, dates, price, discount, contact, owner). Updates "not in this version" | Make updates a planned item. Decide which fields Insightly owns on update (state, PAX, price?) and keep the rest app-owned |
| D3 | Both systems edit the same field | Precedence undefined (edge case, flagged in new spec) | Not applicable yet because there are no updates | Decide together with D2. Suggest: Insightly wins on the fields it owns, the app wins on everything else, with a note in history |
| D4 | Supplier service tracking (US9, FR-025 to 028) | New P1: Hotel, Transfer, Baggage, each Pending confirmation / Almost complete / Complete / Cancelled, separate from the checklist | Not built. Hotel-request tracking was deliberately out of the MVP (A8). Checklist already has "Transfers booked" and "Bags booked" | Confirm it is post-approval (it is marked P1 but the MVP is approved without it). Decide whether it **replaces** the Transfers and Bags checklist items or sits next to them |
| D5 | Number of travellers | PAX Count from Insightly (FR-017) | Count of traveller rows, each with room type, diet, bike height, "travelling with". Insightly intake creates the lead traveller only | Store PAX count as its own number from Insightly, keep traveller rows, and show a warning when they differ |
| D6 | Medical and dietary visibility | Hidden from Finance (FR-045); SC-006 tests it; FR-006 says fields hidden at data level | All roles see all fields (owner decision, Section 3 of current spec) | Choose: keep "everyone sees everything" (no build) or hide medical from Finance (needs a database-level change plus tests) |
| D7 | Who may edit margin | Section 7: view all, **edit Finance only** | Every role can edit every field | Same question as D6. If Finance-only edit is wanted, it is a new restriction |
| D8 | VT reference | Required to create (FR-010, FR-012), unique | Optional and unique when set, because Insightly bookings usually start without one | Keep optional. Required only for manual creation if you want that |
| D9 | Add-ons | Fixed list that admins can edit (FR-052) | Free text with Requested / Confirmed state | Plan an admin-managed add-on list, keep free text meanwhile |
| D10 | "Date Requested" | Dropped (row 22) | Kept as "accommodation requested" date and counted as outstanding | Keep. It was restored in clarification round 2 |
| D11 | Sections missing from the new file | No Import (user story and FR-080 to 099), no Group trips (US8, FR-070 and 071), no Ops log, no CS contact log, no "On trail" note category, no "same hotels as", no legacy-data holding | All of these exist in the current spec, and Import, Ops log, CS log, notes and legacy data are built | Treat as omissions from writing the new file from the first draft. Confirm none were removed on purpose |
| D12 | Legacy finance columns (36 to 38) | Deferred, open question 9 | Preserved as read-only legacy data (built), which answers question 9 | Mark question 9 resolved |
| D13 | List size | 5,000 bookings, under 2 seconds (NFR-003, FR-073) | 2,000 in the spec. The list filters in memory, fine to a few thousand, not tested at 5,000 | Choose the target. 5,000 would need a load test, and probably server-side filtering |
| D14 | Routes beyond Camino | Reminder: validate the data model first; "without redesign" unconfirmed (OQ11, NFR-009) | The booking structure is shared. The database already allows destinations camino, uk, au, nz and alps; only Camino is open, the others show "Coming soon". Le Puy sits inside Camino | Keep the others closed until mapped. Confirm Le Puy counts as Camino. Add a mapping task per route |
| D15 | Group bookings and lead passenger (OQ14) | No field for group or lead traveller; undecided | Lead traveller flag exists on travellers. Group-trip tables exist with no screen. Insightly names often carry the group name in square brackets | Keep open. Decide with group trips (FR-070) |
| D16 | Numbering | Different numbers: sessions FR-005 (ours FR-004), bulk reassign FR-061 (ours FR-052), backups FR-093 (ours FR-102), change history US8 (ours US9), assumptions A6 and A7 reused for other things | Code comments and my status tags use the current numbers | Keep the current numbers; append the new items with new numbers |
| D17 | Cancelled status inside the new file | FR-014 has no Cancelled, but FR-016 and an edge case rely on cancelling | Cancelled exists | Resolved by D1 |
| D18 | Planning inputs | Section 11 sits inside the spec | Separate `plan-inputs.md` (Spec Kit keeps technology out of the spec) | Keep them separate |
| D19 | Opportunity "created" date | Booking creation time comes from Insightly "Opportunity Created" (FR-015) | The app stores its own created time | Store the Insightly created date as an extra field |

## C. New work to add as "Planned" once decided
- Insightly updates, state, PAX and created date (D1, D2, D5, D19). Conflict rule (D3).
- Supplier service tracking (D4).
- Admin-managed add-on list (D9). Route data-model mapping per route (D14).
- Threat map: add "Insightly sync abuse" (the secret in the web address, forged calls, retries).
- Optional restrictions, only if you choose them: medical hidden from Finance, Finance-only margin edit (D6, D7).

## D. What I will do after your answers
1. Merge into `spec.md`: keep the current numbering, append new items with status tags, mark resolved questions, update the status table, `NOTES.md`, `tasks.md` and spec 002.
2. Leave your attached `specs.md` files alone (they are on your computer, not in the project).

## Decisions received and merged (27 Nov)
D1 statuses follow Insightly, WON only after deposit. D2/D3 app updates from the Insightly webhook; field mapping "later", conflict rule open. D4 Hotel added, four supplier states. D5 keep PAX and traveller list, warn on mismatch. D6/D7 no restrictions. D8 VT reference created at WON. D11 no Import; Groups later; Ops and CS logs stay. D13 benchmark list size. D14 other routes later with own tables. D16 keep numbering.
Not answered, assumed and marked `[Unconfirmed]`: D9 add-on list, D10 Date Requested, D12 legacy data, mapping of the 236 existing bookings, SC-001 wording.
