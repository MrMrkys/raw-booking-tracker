# Feature Specification: Booking Tracker (MVP, All Camino Routes)

**Feature Branch**: `001-booking-tracker-camino`
**Created**: 2026-11-22
**Status**: MVP built and live at https://raw-booking-tracker.vercel.app (in testing). Status of every item below was reviewed on 27 Nov 2026. A2 and A6 still await confirmation.
**Input**: User description: "Streamline the internal tracking of bookings for Camino routes. Today bookings live in several Google Spreadsheets with a different format per sales agent, and notes about a booking are scattered across files. Build one web tool, sign-in with company Google accounts (@rawtravel.com), Camino routes first, other routes after the MVP."

> This file says WHAT and WHY only. Technology choices are in `plan-inputs.md` and will be decided in `plan.md`. Evidence for decisions comes from the sample workbook `2027 Camino bookings` (5 agent tabs, Groups, Madeira, hidden Ops tabs).

## Status at 27 Nov 2026

Tags used below: `[Planned]` agreed on 27 Nov, not built, `[Later phase]` agreed, comes back later, `[Removed from scope]` dropped, `[Unconfirmed]` proposed, awaiting the owner, `[Done]` built and live, `[Partly]` some of it built, `[Pending]` not built, `[Deferred]` postponed on purpose, `[Unconfirmed]` needs an owner decision.

| Area | Done | Partly | Pending |
|---|---|---|---|
| Functional requirements (FR) | 46 | 2 | 2 pending, 1 later phase, 10 removed (Import) |

**Not finished** (details on each item, plus the full list of open items in `specs/NOTES.md`):
- From the 27 Nov revision, statuses (FR-014) and Hotel and supplier states (FR-025 to FR-028) are built; Insightly updates wait for the field mapping (OQ1), per-destination tables are a later phase. Group trips are a later phase (FR-070, US8).
- Initials mapping on import (FR-095, A9, deferred). Lead times are editable in Admin > Settings (FR-024) and add-ons come from an admin list (FR-064).
- Five companion documents (NFR-001, NFR-002), reconciliation and pilot (SC-001, SC-003, SC-008). The browser booking-flow test needs a test database to run against.

**Built beyond this spec** (see `specs/003-issues-board-tasks/spec.md`, `specs/002-insightly-intake/spec.md` and `specs/NOTES.md`): client issues, destination bulletin, tasks, dashboard, destination picker and switcher, collapsible sidebar, pop-up editing, auto-fading saved messages, icon actions, add, invite and delete users, Google sign-in button with one generic error, HTTPS and security headers, automatic sign-out, delete-booking confirmation, Insightly intake, favicon.

## Clarifications

### Session 2026-11-22
- Q: What is one "booking"? → A: One booking per VT reference, with its travellers underneath.
- Q: How do App, Transfers, Bags and Docs checklists work? → A: A status (Not done / Done / Not applicable) plus a free-text note, with who and when.
- Q: What does OPS STAFF become? → A: One assigned Ops owner plus a dated Ops log.
- Q: Who sees margins? → A: Anyone who can see the booking.
- Q: Can sales agents see and edit each other's bookings? → A: Yes, all agents see and edit all bookings, with every change logged.
- Q: How is the Manila ("PI") workflow modelled? → A: A dated contact log plus an add-on list with Requested / Confirmed state.
- Q: Which workbook extras are in the MVP? → A: Group trips only. Blackout alerts, hotel-request tracking and the price-adjustment log are out of the MVP.
- Q: Where is client data stored? → A: Sydney, Australia.

### Session 2026-11-27 (revised specs.md, MVP approved by client)
- Q: Where do booking statuses come from? → A: The Insightly Current State: Open, WON, LOST, Abandoned, Suspended. WON is used only after the client has paid the deposit; otherwise Open. LOST, Abandoned and Suspended come from Insightly. (FR-014)
- Q: Does the app update a booking when Insightly changes? → A: Yes, triggered by the Insightly webhook. Which fields are overwritten is "mapped later". (FR-110 onward, see Open Questions)
- Q: Are supplier services on the checklist? → A: Yes. Hotel reservation is added; Hotel, Transfers and Bags use Pending confirmation / Almost complete / Complete / Cancelled. Docs and App keep Not done / Done / Not applicable. (FR-025 to FR-028)
- Q: PAX count or traveller list? → A: Keep both and warn when they differ.
- Q: Any visibility limits? → A: None. All staff can view and edit everything, including margins and medical details.
- Q: Is the VT reference required at creation? → A: No. It is created once the Insightly booking becomes WON.
- Q: Import? → A: Not in the web app. All bookings arrive from Insightly by webhook. (US10, FR-090 to FR-099 removed)
- Q: Group trips? → A: Removed from the MVP, to return later. The Ops log and CS contact log stay.
- Q: List size target? → A: Test list performance to find the real number (5,000 or 2,000).
- Q: Routes other than Camino? → A: Allowed later, each with its own tables. Camino tables stay as they are. Le Puy is part of Camino.
- Q: "Manila"/"PI" naming? → A: Now "CS Team".
- Q: Numbering of merged items? → A: Keep current numbering and fit new items in.

### Session 2026-11-27 (owner answers to the open questions)
- Q: How do the existing bookings map to the new statuses? → A: WON if the deposit is paid, otherwise Open; the old status stays as read-only legacy data (A11, A12). Cancelled bookings became LOST.
- Q: Who wins when Insightly and staff edit the same field? → A: Insightly wins on the fields it owns; the app wins on checklist, notes, Ops and travellers; every overwrite shows in the change history. Which fields Insightly owns is still to be mapped (OQ1).
- Q: Remove Import? → A: Yes, removed from the app.
- Q: Old opportunities? → A: The app ignores opportunities created more than 30 days ago.
- Q: Lead times? → A: 60, 90 and 45 days confirmed, editable by admins (A6, FR-024).
- Q: Add-ons? → A: Admin-managed list (FR-064).
- Q: Date Requested and SC-001? → A: Keep Date Requested; SC-001 reworded.
- Q: Room-sharing pairs and route prefixes? → A: A pair is one booking (A2); ESN and ESP are right.
- Q: Session maximum? → A: 8 hours (FR-004).

### Session 2026-11-22 (round 2)
- Q: What does "PI" stand for? → A: It is the CS team's workstream; the spec keeps the label "PI".
- Q: What is "Date Requested"? → A: The date the request was sent to suppliers. Kept as a milestone.
- Q: Where is "Docs Ready" tracked? → A: In the Docs Ready column (header text is missing in some tabs and the column is empty in the sample copy). Kept as a checklist item.
- Q: Initials-to-person list for import? → A: Skipped for now. Import keeps the original text; mapping initials to users is deferred.
- Q: What is "GT"? → A: Group trip. "Date entered In GT" is the date a booking was entered into a group trip.
- Q: How long is client data kept? → A: It stays on the company's travel documents until further notice. No automatic deletion in the MVP; a retention period is set later.

## 1. Summary

One internal web application replaces the per-agent spreadsheets. Each **booking** is one record with a consistent structure, a status-based checklist, an Ops owner and log, a CS follow-up log, and a single notes timeline. All staff signed in with a `@rawtravel.com` Google account can see and edit all bookings, and every change is recorded with who and when.

The MVP covers **Camino routes only**. The route list must be extendable so other destinations can be added later without redesign.

## 2. Problems and Goals

**Problems today (seen in the sample workbook)**
- Five agent tabs plus Groups use slightly different columns (extra "TA", "BOOKINGS REASSIGNED TO", "Sales staff", "Margin at Booked"), so nothing can be compared or filtered across them.
- Checklist columns (App, transfers, Bags) hold free-text notes, so nobody can see at a glance what is outstanding.
- One VT reference covers several travellers across rows, using `"` ditto marks, and some cells hold two refs or "TBD".
- Dates are a mix of real dates and text ("22/10/27", "5 May 2027", "4 APR 2027") and some have the wrong year. Date columns also hold notes ("leaving early Sep", "POC phrasebook").
- Margins are mixed formats (0.45, 45.0, "multiple bookings", "N/A", "na").
- Ops and CS entries are "date + initials" text with no structure ("06/11 MN", "14JUL | NB Add on").
- Hotel request tracking, payments and room allocations sit in separate, mostly hidden, tabs.

**Goals**
- G1. One consistent booking record that Sales, Ops and the CS team all work from.
- G2. At-a-glance visibility of what is outstanding per booking and across bookings.
- G3. One timeline of notes and logs per booking.
- G4. Company-only access, with a full change history because everyone can edit.
- G5. A safe, checkable move of existing Camino bookings out of the spreadsheets.

**Out of scope for the MVP**
- Replacing Vuetrip (VT) or Insightly. VT stays the system of record for itineraries and documents.
- Automatic sync with VT or Insightly (separate integration project; VT reference storage must stay compatible with it).
- Client-facing access.
- Payment processing, invoicing or accounting. Payment dates are recorded only.
- Madeira, Italy and other non-Camino products.
- Blackout and event alerts, per-hotel request tracking, and a price-adjustment log (all planned for later; their source columns are still preserved on import, see Section 7).

## 3. Users and Roles

All roles can view and edit all bookings and all fields (owner decision). Roles exist so work lists ("My bookings"), attribution in logs, and future restrictions work without redesign. Permissions must be data-driven so they can be tightened later without rebuilding.

| Role | Who | Notes |
|---|---|---|
| Sales Agent | Sales team | Owns bookings they create; sees all |
| Operations Staff | Ops team | Can be assigned as a booking's Ops owner |
| CS Team | Customer service follow-up team | Writes the contact log and add-on list |
| Finance | Finance staff | No extra access in MVP |
| Admin | Team Leader and delegates | Only role that can manage users and roles, import or undo imports, permanently delete, export, bulk-reassign, edit the route list, and override date rules |

"Manila" and "PI" are legacy names from the sheets for the Customer Service Team (CS Team). This spec and the app now say **CS Team**; the legacy names remain only in the source column names in Section 7 and in the clarification history.

## 4. User Scenarios & Testing *(mandatory)*

### User Story 1 - Sign in with company Google account (Priority: P1) — `[Done]`

Staff sign in with their `@rawtravel.com` Google account. No separate password.

**Why this priority**: Nothing else is safe to build or test without it.

**Independent Test**: Sign in with a company account, a personal Gmail account, and a disabled company account. Only the first gets in.

**Acceptance Scenarios**:
1. **Given** I am not signed in, **When** I open any page, **Then** I am sent to sign in and see no booking data.
2. **Given** an enabled `@rawtravel.com` account, **When** sign-in completes, **Then** I land on the booking list.
3. **Given** a personal Gmail or other company's account, **When** sign-in completes, **Then** access is refused with a clear message and no session is created.
4. **Given** an Admin disables my account, **When** I next make a request, **Then** my access ends.
5. **Given** I am signed in but have no role, **When** I open the app, **Then** I see "contact your administrator" and no booking data.

---

### User Story 2 - Create and view a booking (Priority: P1) — `[Done]`

A Sales Agent creates a booking with trip details, pricing, and one or more travellers. Anyone can open it and see everything in one place.

**Why this priority**: This is the core replacement for the spreadsheet row.

**Independent Test**: Create a booking with two travellers and a discount. Open it as another user and confirm all details and the calculated net price show.

**Acceptance Scenarios**:
1. **Given** I am a Sales Agent, **When** I create a booking with route, trip start date, sales agent, and at least one traveller (first name, surname), **Then** it saves and appears in the list.
2. **Given** a VT reference is already used by another booking, **When** I enter it, **Then** I am told and offered a link to the existing booking.
3. **Given** the VT reference does not exist yet, **When** I save, **Then** the booking saves and shows "Awaiting VT reference" in its outstanding items.
4. **Given** I enter sale price per person and discount per person, **When** I save, **Then** net price per person is calculated and cannot be typed over, and total price is net price times the number of travellers.
5. **Given** a date is impossible (for example paid in full before booked), **When** I save, **Then** I see which field and why, and nothing is saved.
6. **Given** a booking has a travel agent name, **When** I view it, **Then** it is marked as a travel-agent booking.

---

### User Story 3 - Checklist and milestone dates (Priority: P1) — `[Done]`

Sales and Ops set the status of Docs ready, App created, Transfers booked and Bags booked, add a note to each, and record milestone dates, so everyone can see what remains.

**Why this priority**: This is the main reason the spreadsheets exist.

**Independent Test**: Set Transfers to Done with a note "Private transfer from Santiago airport". Confirm who and when are recorded, and that the booking drops off the "outstanding transfers" filter.

**Acceptance Scenarios**:
1. **Given** a booking, **When** I set a checklist item to Done, **Then** the booking shows who and when.
2. **Given** an item does not apply, **When** I set it to Not applicable, **Then** it no longer counts as outstanding.
3. **Given** a checklist item, **When** I add a note (for example "1 bag direct to Santiago"), **Then** the note stays with that item.
4. **Given** a booking, **When** I view it, **Then** I see one outstanding-items summary from checklist states, missing milestone dates, open CS follow-ups and a missing VT reference.
5. **Given** I record a deposit date earlier than the booked date, **When** I save, **Then** it is rejected unless I am an Admin who gives a reason.

---

### User Story 4 - Find and filter bookings (Priority: P1) — `[Done]`

Users search and filter the list, and use saved views.

**Why this priority**: A tracker nobody can search will not replace the spreadsheets.

**Independent Test**: Search by surname, VT reference and trip code; apply the "Needs attention" view.

**Acceptance Scenarios**:
1. **Given** the list, **When** I search by traveller surname, first name, VT reference or trip code, **Then** matching bookings appear (a booking matches on any of its travellers).
2. **Given** the list, **When** I filter by start date range, sales agent, Ops owner, route, status, checklist state or payment state, **Then** only matching bookings appear.
3. **Given** the list, **When** I open "Needs attention", **Then** I see bookings with outstanding items whose trip starts within the configured lead time.
4. **Given** I am an Ops Staff member, **When** I open "My bookings", **Then** I see bookings where I am the Ops owner.

---

### User Story 5 - Notes timeline and special sections (Priority: P1) — `[Done]`

Users add dated notes to a booking. Special requests, client expectations, on-trail issues and dietary/medical details have their own labelled places.

**Why this priority**: Scattered notes are one of the two main complaints.

**Independent Test**: Add a note, then try to edit and delete it. Confirm the original stays visible in history.

**Acceptance Scenarios**:
1. **Given** a booking, **When** I add a note, **Then** it is stored with my name, time and category (General, Sales, Ops, CS, Finance, On trail).
2. **Given** a saved note, **When** I try to change or delete it, **Then** the change is tracked and the original stays visible in history.
3. **Given** a booking, **When** I open it, **Then** special requests, client expectations, on-trail issues and each traveller's dietary/medical details appear in separate labelled sections.

---

### User Story 6 - Ops owner and Ops log (Priority: P1) — `[Done]`

Operations has one assigned owner per booking and a dated log of actions ("requested Parador, awaiting reply").

**Why this priority**: The OPS STAFF column is the main hand-off between Sales and Ops.

**Independent Test**: Assign an Ops owner, add two log entries, and confirm "My bookings" shows the booking for that owner only.

**Acceptance Scenarios**:
1. **Given** a booking, **When** an Admin or Sales Agent assigns an Ops owner, **Then** that person sees it in "My bookings".
2. **Given** a booking, **When** an Ops user adds a log entry, **Then** it records date, person and text, and appears in the booking timeline.
3. **Given** an Ops user is deactivated, **When** an Admin views that user, **Then** their open bookings are listed for reassignment.

---

### User Story 7 - CS team contact log and add-ons (Priority: P2) — `[Done]`

The CS team records whether the client may be contacted, logs each contact (insurance, address and contact details, add-on follow-up), tracks add-ons from Requested to Confirmed, and notes follow-up needed.

**Why this priority**: Needed for daily CS Team work, but the app is useful to Sales and Ops without it.

**Independent Test**: Set "may not be contacted" and confirm a "Do not contact" marker. Add an add-on, mark it Requested, then Confirmed.

**Acceptance Scenarios**:
1. **Given** the client may not be contacted, **When** anyone opens the booking, **Then** a prominent "Do not contact" marker shows.
2. **Given** a contact, **When** the CS team logs it, **Then** the entry records date, person and type.
3. **Given** an add-on, **When** it is recorded, **Then** it shows Requested until someone marks it Confirmed.
4. **Given** follow-up is needed, **When** it is added, **Then** it appears in the outstanding-items summary and the "Needs attention" view.

---

### User Story 8 - Group trips (Priority: P2) — `[Later phase]` _removed from the MVP on 27 Nov, to return later_

A group trip (for example "FL 39 Day Le Puy to St Jean MIX Group", "2 x TWIN | 3 x SINGLE", FULL) links the individual bookings travelling on it, so Ops can see the whole group and its room mix.

**Why this priority**: Groups are tracked on their own tab today, but individual bookings must work first.

**Independent Test**: Create a group, add three bookings to it, mark it FULL, and view the group's travellers and room mix in one place.

**Acceptance Scenarios**:
1. **Given** a group trip with a trip code and description, **When** I link bookings to it, **Then** I see all linked bookings and travellers together.
2. **Given** a traveller pair sharing a twin room, **When** I record "travelling with", **Then** the link shows on both travellers.
3. **Given** a group is full, **When** I mark it FULL, **Then** this shows on the group, and a waitlist note can be added.
4. **Given** a booking should use the same hotels as another booking, **When** I add that reference, **Then** it shows on the booking.

---

### User Story 9 - Change history (Priority: P1) — `[Done]`

Because everyone can edit everything, every field change is recorded and viewable.

**Why this priority**: This replaces permissions as the main control, so it ships with the MVP.

**Independent Test**: Change the discount, then open history and confirm field, old value, new value, person and time.

**Acceptance Scenarios**:
1. **Given** any field is changed, **When** I open history, **Then** I see field, old value, new value, user and time.
2. **Given** two users edit the same booking at once, **When** the second saves, **Then** they are warned and shown the differences.
3. **Given** a booking is reassigned to another sales agent, **When** I view history, **Then** the previous agent is recorded.

---

### User Story 10 - Import existing Camino bookings (Priority: P2) — `[Removed from scope]` _bookings come from Insightly by webhook; no Import in the web app (27 Nov)_

An Admin imports bookings from the existing agent tabs.

**Why this priority**: Without it, adoption stalls. It is P2 because new bookings can be created first.

**Independent Test**: Import one agent tab. Review the preview, confirm, then undo the batch.

**Acceptance Scenarios**:
1. **Given** a tab export, **When** I upload it, choose the sales agent and map columns, **Then** I see a preview of every row as valid, warning or error before anything saves.
2. **Given** ditto marks (`"`) or several rows with the same VT reference, **When** previewed, **Then** rows are grouped into one booking with several travellers.
3. **Given** a cell with two refs ("A36907/ A36908"), **When** previewed, **Then** the first becomes the primary VT reference and the other is stored as an additional reference.
4. **Given** a date is text or has an odd year, **When** previewed, **Then** I see the interpreted date (day first, Australian format) and a warning for suspicious dates.
5. **Given** a date column contains a note, or a margin is non-numeric, **When** imported, **Then** the text is moved to the booking's notes and the field is left empty. Nothing is silently dropped.
6. **Given** "OPS STAFF" or "PI Contacted" values like "06/11 MN" or "14JUL | NB Add on", **When** imported, **Then** they become log entries with the date read where possible and the full original text kept. Initials are not mapped to users in the MVP.
7. **Given** a duplicate VT reference, **When** previewed, **Then** I choose to skip or update, and nothing is overwritten silently.
8. **Given** the import completes, **When** I view the report, **Then** I see counts of created, skipped and failed rows and can download failed rows with reasons.
9. **Given** an import was wrong, **When** I undo it, **Then** every booking created by that batch is removed or archived together.

---

### User Story 11 - Export (Priority: P3) — `[Done]`

An Admin exports the filtered list to CSV for reconciliation.

**Why this priority**: Useful, not needed for daily work.

**Independent Test**: Export a filtered list as Admin and confirm the export is logged. Confirm a non-Admin cannot export.

**Acceptance Scenarios**:
1. **Given** a filtered list, **When** an Admin exports, **Then** the file matches the filter and the export is logged.
2. **Given** I am not an Admin, **When** I look for export, **Then** it is not available.

### Edge Cases
- Two refs in one cell, "TBD" in the VT reference column, or a booking whose VT reference is created later.
- A traveller's name is entered as "Jennifer (Jenny)", or a first name holds two people.
- Trip code date does not match the trip start date. Show a warning.
- A trip start date moves. "Needs attention" recalculates.
- A booking is cancelled. It leaves active lists but stays searchable and restorable by an Admin.
- A booking is imported with only partial data. It is created with warnings if the minimum fields are present.
- A user's Google account leaves the company domain. Access ends without any app-side action.
- A user changes email address. History stays linked to the same person.
- Net price in the source does not equal price minus discount. Flag it on import.
- Money is only in AUD. Other currencies are out of scope.
- `[Planned]` PAX count and traveller list differ. Show a warning, keep both.
- `[Planned]` Insightly updates a booking after staff edited it in the app. Precedence is undecided (see Open Questions).
- `[Planned]` An Insightly opportunity moves WON back to Open, or to LOST, Abandoned or Suspended. The booking status follows.
- `[Planned]` A booking exists without a VT reference until it becomes WON.

## 5. Requirements *(mandatory)*

### Functional Requirements

**Authentication and access**
- **FR-001** `[Done]`: System MUST require Google sign-in and grant access only to accounts in the `rawtravel.com` domain, enforced on the server side and not only on the sign-in screen.
- **FR-002** `[Done]`: System MUST assign each user exactly one role and MUST show no booking data to a signed-in user without a role.
- **FR-003** `[Done]`: Admins MUST be able to enable, disable and change the role of users.
- **FR-004** `[Done]`: Sessions MUST expire after inactivity and after a maximum length, enforced on the server. Set to 30 minutes idle (warning 2 minutes before) and 8 hours maximum (owner decision 27 Nov; was 10), following OWASP guidance (15-30 min idle for lower-risk apps, 4-8 h absolute for an office day); changeable with SESSION_IDLE_MINUTES and SESSION_MAX_HOURS. To be confirmed in the Login Rules document.
- **FR-005** `[Done]`: Permissions MUST be configuration, not hard-coded, so field-level or role-level restrictions can be added later without redesign.
- **FR-006** `[Done]`: Only Admins MAY manage users and roles, import or undo imports, permanently delete, export, bulk-reassign, edit the route list and override date rules.

**Booking record**
- **FR-010** `[Done]`: System MUST store one booking per party travelling together, with its own internal ID, an optional primary VT reference, and optional additional VT references.
- **FR-011** `[Done]`: A VT reference, when set, MUST be unique. It MAY be empty or "pending" because it is created in Vuetrip after the booking exists.
- **FR-012** `[Done]`: Required to create a booking: route, trip start date, sales agent, and at least one traveller (first name and surname). Everything else is optional.
- **FR-013** `[Done]`: Route MUST come from an Admin-managed list. Import SHOULD suggest a route from the trip-code prefix.
- **FR-014** `[Done]` _existing bookings migrated 27 Nov (migration 0015); WON needs a deposit date, LOST/Abandoned/Suspended need a reason_: System MUST use the Insightly Current State as the booking status: **Open, WON, LOST, Abandoned, Suspended**, pulled from Insightly (decision 27 Nov). WON is used only once the client has paid the deposit; until then the status is Open. Cancelling MUST NOT delete. A finished trip is shown by a date-based badge, not a stored status.
- **FR-015** `[Done]`: System MUST record who created and last changed a booking, and when.
- **FR-016** `[Done]`: Each booking MUST support one or more travellers. The number of travellers is the count of its traveller records.
- **FR-017** `[Done]`: Each traveller MUST hold first name, surname, an optional room type (Single, Double/Twin), dietary and medical details (one merged field), bike height (shown only for cycling trips), and an optional "travelling with" link to another traveller.
- **FR-018** `[Done]`: System MUST store trip code, trip description, trip start date, travel agent name and date leaving Australia (if early) on the booking.
- **FR-019** `[Done]` _warning shown on the booking page (Insightly bookings build the code from the start date, so they always match)_: System SHOULD warn when the date inside the trip code differs from the trip start date.

**Checklist, dates and outstanding items**
- **FR-020** `[Done]`: System MUST provide the checklist items Docs ready, App created, Transfers booked, Bags booked (and Hotel reservation, FR-025). Docs and App have the status Not done, Done or Not applicable; Transfers, Bags and Hotel use the supplier states in FR-026. Each has a free-text note, and who and when.
- **FR-021** `[Done]`: System MUST store these milestone dates on the booking: date booked, welcome letter sent, deposit paid, paid in full, pack mailed, app and PDF sent, date leaving Australia, and date accommodation requested (the date the request was sent to suppliers).
- **FR-022** `[Done]`: System MUST reject impossible date combinations unless an Admin overrides with a reason.
- **FR-023** `[Done]`: System MUST show an outstanding-items summary per booking from checklist states, missing milestone dates, open CS follow-ups and a missing VT reference.
- **FR-024** `[Done]` _A6 defaults in code, admins override them in Admin > Settings (migration 0017)_: System MUST provide a "Needs attention" rule: outstanding items and trip start within a configurable number of days (default proposals in Section 9).
- **FR-025** `[Done]`: The checklist MUST include a **Hotel reservation** item next to Transfers and Bags. Operations tracks supplier-side progress here; it is part of the checklist (decision 27 Nov), not a separate section.
- **FR-026** `[Done]`: Hotel, Transfers and Bags MUST use the states **Pending confirmation, Almost complete, Complete, Cancelled**. "Complete" means Ops has finished all requests for that service on that booking; it does not mean the other services or the booking are complete. Docs and App keep Not done / Done / Not applicable.
- **FR-027** `[Done]`: The system MUST record who changed a supplier status and when, including a move backward from Complete (for example to Cancelled), and the change MUST appear in the change history.
- **FR-028** `[Done]`: Supplier statuses other than Complete MUST count as outstanding items (FR-023). Not applicable is also allowed on supplier items and does not count, so bookings without transfers or bags stay clear.

**Pricing and margin**
- **FR-030** `[Done]`: System MUST store, per booking, sale price per person, discount per person (AUD), margin at sell before discount, margin at sell after discount, and margin at confirmation. A "margin at booked" value is kept for group imports.
- **FR-031** `[Done]`: System MUST calculate net price per person (price minus discount) and total price (net price times travellers), and MUST NOT allow them to be typed over.
- **FR-032** `[Done]`: Margins MUST be stored as a single numeric percentage. Non-numeric source values ("multiple bookings", "N/A", "na") MUST be moved to notes on import.
- **FR-033** `[Done]`: Margins and prices MUST be visible to anyone who can see the booking (owner decision).
- **FR-034** `[Done]`: Every change to price, discount and margin MUST appear in the change history.

**Notes and client information**
- **FR-040** `[Done]`: System MUST provide a booking timeline of notes with author, time and category (General, Sales, Ops, CS, Finance, On trail). Notes MUST NOT be silently editable or deletable.
- **FR-041** `[Done]`: Special requests and client expectations MUST be separate free-text fields on the booking.
- **FR-042** `[Done]`: Dietary and medical details MUST be one field per traveller (merging the two source columns).
- **FR-043** `[Done]`: "On Trail Issues" MUST be recorded as notes with the category On trail.

**Ops**
- **FR-050** `[Done]`: System MUST record one Ops owner per booking, chosen from users with the Operations role.
- **FR-051** `[Done]`: System MUST provide a dated Ops log per booking with date, person and text.
- **FR-052** `[Done]` _Admin > Reassign; the Users page links a switched-off person's open bookings to it_: Admins MUST be able to bulk-reassign Ops owner and sales agent, and the previous value MUST be kept in history.

**CS Team workflow ("PI" in the legacy sheets)**
- **FR-060** `[Done]`: System MUST record whether the client may be contacted (Yes, No, Not recorded) and MUST show a prominent "Do not contact" marker when No.
- **FR-061** `[Done]`: System MUST provide a dated CS contact log with date, person and type (insurance, address and contact details, add-on follow-up, other).
- **FR-062** `[Done]`: System MUST record add-ons as separate lines, each with a name (free text), state Requested or Confirmed, and dates and people for each state.
- **FR-063** `[Done]`: Open CS follow-ups MUST count as outstanding items.
- **FR-064** `[Done]` _Admin > Settings; the list started from the add-on names already in use; when it is empty staff type freely_: Add-on names SHOULD come from an Admin-managed list that can be altered or added to (proposed in the new specs.md; today add-on names are free text). Not yet confirmed by the owner.

**Groups**
- **FR-070** `[Later phase]` _tables exist, unused; group trips return in a later phase (27 Nov)_: System MUST support a group trip with trip code, description, optional group VT reference, room mix text, a FULL flag and a waitlist note, linking many bookings. Each link MUST record the date the booking was entered into the group trip ("Date entered In GT").
- **FR-071** `[Done]` _kept as a free-text reference_: A booking MAY reference another booking whose hotels it should match.

**List and search**
- **FR-080** `[Done]`: List MUST be searchable by traveller surname and first name, VT reference and trip code.
- **FR-081** `[Done]`: List MUST filter by start date range, route, status, sales agent, Ops owner, checklist state and payment state.
- **FR-082** `[Done]`: System MUST provide saved views: "Needs attention", "My bookings", "Departing in the next 30 days", "Awaiting deposit or balance".

**Import**
- **FR-090** `[Removed from scope]` _Import is not part of the web app (27 Nov); all bookings arrive from Insightly. The 236 bookings already imported stay_: Admins MUST be able to upload CSV or XLSX, choose the sales agent for the file, and map columns to fields.
- **FR-091** `[Removed from scope]` _Import is not part of the web app (27 Nov); all bookings arrive from Insightly. The 236 bookings already imported stay_: System MUST show a validation preview and MUST NOT save until the Admin confirms.
- **FR-092** `[Removed from scope]` _Import is not part of the web app (27 Nov); all bookings arrive from Insightly. The 236 bookings already imported stay_: Import MUST group rows by VT reference and ditto marks into one booking with several travellers.
- **FR-093** `[Removed from scope]` _Import is not part of the web app (27 Nov); all bookings arrive from Insightly. The 236 bookings already imported stay_: Import MUST read dates day-first, show interpreted dates in the preview, and warn on suspicious dates (for example a deposit paid a year after booking).
- **FR-094** `[Removed from scope]` _Import is not part of the web app (27 Nov); all bookings arrive from Insightly. The 236 bookings already imported stay_: Import MUST move text found in date or numeric columns into notes instead of dropping it.
- **FR-095** `[Removed from scope]` _Import is not part of the web app (27 Nov); all bookings arrive from Insightly. The 236 bookings already imported stay_: Import MUST turn "date + initials" values (for example "06/11 MN") into log entries, reading the date where it can and always keeping the full original text. Mapping initials to named users is deferred (A9).
- **FR-096** `[Removed from scope]` _Import is not part of the web app (27 Nov); all bookings arrive from Insightly. The 236 bookings already imported stay_: Import MUST preserve source columns that have no field yet (Total Sales Price AUD SE, Margin, Date) as read-only legacy data on the booking.
- **FR-097** `[Removed from scope]` _Import is not part of the web app (27 Nov); all bookings arrive from Insightly. The 236 bookings already imported stay_: Import MUST flag rows where net price does not equal price minus discount.
- **FR-098** `[Removed from scope]` _Import is not part of the web app (27 Nov); all bookings arrive from Insightly. The 236 bookings already imported stay_: Every import MUST be a batch that can be reviewed and undone as a whole, with a report and downloadable error rows.
- **FR-099** `[Removed from scope]` _Import is not part of the web app (27 Nov); all bookings arrive from Insightly. The 236 bookings already imported stay_: Import MUST handle duplicates by VT reference, letting the Admin choose skip or update.

**Audit**
- **FR-100** `[Done]`: System MUST keep an immutable change history for every field (who, when, old, new).
- **FR-101** `[Done]` _refused sign-ins are logged as `sign_in_refused` with the reason, the email when known and the IP; the login page still shows one generic message_: System MUST log security events: sign-ins, refused sign-ins, role changes, exports, imports, deletions.
- **FR-102** `[Done]` _nightly copy of every app table to a private Supabase Storage bucket (Vercel Cron, needs `CRON_SECRET`), kept 30 days; Admin > Backups downloads a day's data or its restore SQL; the restore round trip is tested on every test run. The copy lives in the same Supabase project, so it covers lost or damaged data, not loss of the whole project_: System MUST support daily backups and a tested restore (proposed targets: lose at most 24 hours, restore within one business day).

**Retention**
- **FR-103** `[Done]`: System MUST NOT delete client data automatically in the MVP. Data is kept until further notice, and a retention period will be set later in the Data Rules document. Permanent deletion stays Admin-only and logged (FR-006, FR-101).

### Key Entities

- **Booking**: one party travelling together. Holds internal ID, VT references, trip code and description, route, dates, status, pricing and margins, checklist, Ops owner, sales agent, travel agent, special requests, expectations.
- **Traveller**: first name, surname, room type, dietary and medical details, bike height, "travelling with".
- **Group Trip**: trip code, description, group VT reference, room mix, FULL flag, waitlist note; links bookings.
- **Route**: Admin-managed destination or product family (for example Camino Frances, Camino Portugues, Le Puy).
- **Checklist Item**: type, status, note, who and when.
- **Note**: author, time, category, booking link.
- **Ops Log Entry**: date, person, text.
- **CS Contact Log Entry**: date, person, type, text.
- **Add-on**: name, state, requested and confirmed dates and people.
- **User**: Google identity, role, active flag, display name, initials.
- **Change History Entry**: booking, field, old value, new value, user, time.
- **Audit Event**: type, user, time, detail.
- **Import Batch**: source file, user, time, row outcomes, undo status.
- **Legacy Data**: read-only preserved source values with no field yet.

## 6. Non-Functional Requirements

- **NFR-001 Security** `[Partly]` _companion security documents not written_: Company-only access; every edit is attributable. Detailed rules go in Security Rules and Login Rules.
- **NFR-002 Privacy** `[Pending]` _Data Rules document and retention period pending_: Client names and dietary or medical details are personal data. Retention, access and deletion rules go in Data Rules.
- **NFR-003 Scale** `[Done]` _in-memory filtering, fine to a few thousand bookings_: 2027 Camino is about 360 traveller rows today. The list must stay responsive at 2,000 bookings (several years of history).
- **NFR-004 Availability** `[Done]`: Business-hours availability is enough for the MVP.
- **NFR-005 Usability** `[Partly]` _not timed with real agents_: A trained agent can create a typical booking in under 3 minutes. Desktop is primary; phone-width must be usable.
- **NFR-006 Accessibility** `[Partly]` _contrast and reduced-motion handled; no formal audit_: WCAG 2.1 AA for core flows (proposed).
- **NFR-007 Data location** `[Done]`: Client data is stored in Sydney, Australia (owner decision).
- **NFR-008 Extensibility** `[Done]`: Adding a route, checklist item or role restriction must not need a redesign.

## 7. Field Mapping: Workbook Columns to the Tracker

Source: agent tabs (Adrian, Liz, Lilia, Caleb, Liana) and Groups. Level B = booking, T = traveller.

| Source column | Decision | Target | Level |
|---|---|---|---|
| Docs Ready (header text missing in some tabs; column empty in the sample) | Keep | Checklist: Docs ready | B |
| App | Keep | Checklist: App created (+ note) | B |
| transfers | Keep | Checklist: Transfers booked (+ note) | B |
| Bags | Keep | Checklist: Bags booked (+ note) | B |
| Dietery req / Dietary requirements / Medical and Dietary requirements | Merge | Traveller: dietary and medical | T |
| On Trail Issues | Keep | Note, category On trail | B |
| OPS STAFF | Split | Ops owner (when a clear person) + Ops log entries | B |
| SPECIAL REQUESTS | Keep | Special requests | B |
| BOOKINGS REASSIGNED TO | Keep | Sales agent (current) + history of previous agent | B |
| VT REFERENCE / VT/App ref | Keep | VT reference (+ additional refs) | B |
| TRIP CODE | Keep | Trip code | B |
| TA | Keep | Travel agent name | B |
| Client Name / Name | Keep | Traveller first name | T |
| Client Surname / Surname | Keep | Traveller surname | T |
| Trip Start date / START date | Keep | Trip start date | B |
| Trip Description / Trip | Keep | Trip description (room type suggested from DOUBLE / TWIN / SINGLE) | B, T |
| Date booked | Keep | Milestone: booked | B |
| Client Expectations / Client Profile / expectations | Keep | Client expectations | B |
| Date Welcome letter sent | Keep | Milestone | B |
| Date Dep Paid | Keep | Milestone: deposit paid | B |
| Sale price pp | Keep | Price per person (AUD) | B |
| Discount $ | Keep | Discount per person (AUD) | B |
| Sale price pp less DIS | Calculated | Net price per person | B |
| Margin at sell Before DIS | Keep | Margin at sell before discount | B |
| Margin at sell After DIS | Keep | Margin at sell after discount | B |
| Date Requested / Date Req | Keep (date requested from suppliers) | Milestone: accommodation requested | B |
| Margin at confirmation / Margin at confirmation - DIS | Keep | Margin at confirmation | B |
| Margin at Booked | Keep | Margin at booked | B |
| Date Paid in Full | Keep | Milestone | B |
| Date Pack mailed | Keep | Milestone | B |
| Date APP & PDF sent | Keep | Milestone | B |
| Date leaving Aust if early | Keep | Date leaving Australia | B |
| Travel agent Name | Keep | Travel agent name | B |
| Height for Bike Trips | Keep, conditional | Traveller: bike height | T |
| PI Contact Y/N | Keep | Client may be contacted | B |
| PI Contacted re Insurance, address & contact details | Split | CS contact log | B |
| PI Add-Ons Requested | Keep | Add-on line, state Requested | B |
| PI Add-Ons Confirmed | Keep | Add-on line, state Confirmed | B |
| Additional PI Follow-Up | Keep | CS follow-up (counts as outstanding) | B |
| Date entered In GT | Keep (GT = group trip) | Date the booking was entered into the group trip | Group link |
| Total Sales Price AUD SE | Preserve | Legacy data (price-adjustment log is later) | B |
| Margin (second) | Preserve | Legacy data | B |
| Date (second) | Preserve | Legacy data | B |
| Notes | Replace | Notes timeline (General) | B |
| Sales staff (Groups) | Keep | Sales agent | B |
| Group header rows (VT/App ref, trip code, "2 x TWIN \| 3 x SINGLE", FULL) | Keep | Group Trip | G |

Top-of-tab content (blackout dates, route owners, margin guidance, Insightly link) is not imported in the MVP.

## 8. Success Criteria *(mandatory)*

### Measurable Outcomes
- **SC-001** `[Pending]` _real 2027 import and reconciliation not done_: 100% of active 2027 Camino bookings are imported and reconciled against the tabs before cut-over, with differences explained. _Reworded 27 Nov: Insightly opportunities are reconciled against the 236 existing bookings before cut-over._
- **SC-002** `[Partly]` _built; not timed_: An agent finds any booking by surname or VT reference in under 10 seconds.
- **SC-003** `[Pending]` _pilot not started_: After a 2-week pilot, all Camino agents record new bookings only in the tool and the old tabs are set to read-only.
- **SC-004** `[Done]`: For any booking, Ops or the CS Team can see what is outstanding without asking the sales agent.
- **SC-005** `[Partly]` _enforced in code and database; 30-day live period not complete; named Gmail addresses can be invited_: Zero successful sign-ins from accounts outside `rawtravel.com`, in testing and the first 30 days.
- **SC-006** `[Done]`: 100% of field changes (including price and margin) appear in the change history with person and time.
- **SC-007** `[Done]`: Import preview catches every row with a non-date in a date column or a non-number in a margin column.
- **SC-008** `[Pending]` _survey after pilot_: At least 80% of pilot users say the tool is faster than the spreadsheet for daily tasks.

## 9. Assumptions

- A1. Pricing and discount apply per person to every traveller on the booking. Evidence: pairs in Groups carry the same price and discount on both rows.
- A2. A group member pair sharing a room is one booking, and a single traveller is their own booking. Evidence: pairs share dates, singles have their own. Confirmed by the owner 27 Nov.
- A3. All money is AUD. Dates are day-first (Australian) on import.
- A4. Vuetrip remains the source for itineraries and documents. This tool neither reads nor writes VT in the MVP.
- A5. Existing tabs can be exported to CSV or XLSX.
- A6. "Needs attention" default lead times (to confirm): Docs ready 60 days, balance paid 90 days, transfers, bags and hotel reservation 45 days before start. Confirmed by the owner 27 Nov; admins will be able to change them.
- A7. Margin visibility follows the owner decision (everyone who can see a booking). Because of this, the change history, Admin-only export and the threat map carry the protection. Revisit before launch. `[Revisit before launch]`
- A8. Hotel-request tracking, blackout alerts and price-adjustment log are later phases.
- A9. Mapping initials (MN, ED, JR, SV, AE and others) to named users on import is deferred. Imported log entries keep the original text and the person field stays empty until it is added. `[Deferred]`
- A11 (confirmed 27 Nov, migrated by 0015). Existing bookings map to the new statuses as: deposit paid then WON, otherwise Open; cancelled bookings become LOST; finished trips get the date-based Departed badge.
- A12 (confirmed 27 Nov). Legacy fields (for example Date Requested, Active/Completed/Cancelled) stay on existing bookings.
- A13. Each destination other than Camino gets its own tables later; the shared `bookings.destination` check is revisited then.
- A10. Client data kept "until further notice" means no automatic deletion in the MVP; a retention period is set later in Data Rules.

## 10. Open Questions (27 Nov)

| # | Question | Assumed meanwhile |
|---|---|---|
| OQ1 | Which fields does an Insightly update overwrite? | Open: the owner is mapping the Insightly fields first |
| OQ2 | Conflict rule when staff edited a field the webhook now changes | Decided 27 Nov: Insightly wins on its fields, the app on checklist, notes, Ops, travellers; overwrites shown in history |
| OQ3 | Map the existing 236 bookings to the new statuses | Decided and migrated: deposit paid then WON, else Open (cancelled became LOST) |
| OQ4 | Admin-managed add-on list (FR-064) | Decided: admin-managed list, planned |
| OQ5 | Keep "Date Requested" | Decided: kept |
| OQ6 | Keep legacy data on existing bookings | Decided: kept, including the old status |
| OQ7 | SC-001 wording | Decided: reworded |
| OQ8 | Remove Import code from the app (Admin > Import) | Decided and done: removed |
| OQ9 | Per-destination tables versus the shared `bookings.destination` | Leave as is |
| OQ10 | List performance target (5,000 or 2,000) | Benchmark first |

