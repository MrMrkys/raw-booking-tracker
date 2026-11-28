# Feature Specification: Booking Page Layout

**Feature Branch**: `005-booking-page-layout`

**Created**: 2026-11-28

**Status**: Approved by owner 28 Nov 2026 (spec only, nothing built)

**Input**: Owner's layout remarks, sheet "RAW BOOKING Tabs" of `Insightly_Mapping.xlsx`: "Remain as is" for most fields, plus the changes below; "Critique using impeccable and ui ux pro max skill to revise the view" for Ops and CS, Notes, and History and status.

> Evidence: an Impeccable critique of the booking page (dual-agent, 28 Nov 2026, local fake data only, never the live app) and the ui-ux-pro-max UX guidelines (rows cited as UUPM-#). Score 20/40; consistency (1/4) and cognitive load (5 of 8 checks failing) are the weakest areas. Related: `specs/004-insightly-sync` (Insightly badges, Passenger count, Sales agent from User Responsible).
>
> Tags: `[Owner]` asked for in the sheet, `[Critique]` added from the critique, `[NEEDS CLARIFICATION]` owner to decide.

## Why

Staff work one booking across 8 tabs with 4 different ways to save (per-traveller Save, one Save shared by two tabs, checklist autosave, add-only logs). Ops and CS fields are read on one tab and edited on another. The goal: each team finds its fields in its own box, and saving works the same way everywhere.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ops and CS each have their own box (Priority: P1)

An Ops person opens the Ops and CS tab and sees the Ops owner, the Ops log and add-ons in one box. A CS person sees contact permission, CS follow-up and the CS contact log in a separate box.

**Independent Test**: Change Ops owner and CS follow-up from the Ops and CS tab only; both save and show in history.

**Acceptance Scenarios**:
1. **Given** the Ops and CS tab, **Then** the Ops box holds Ops owner, Ops log, Add-ons; the CS box holds "May we contact the client?", CS follow-up, CS contact log. `[Owner]`
2. **Given** the client must not be contacted, **Then** a banner spans the top of the CS box. `[Critique]`
3. **Given** Booking details, **Then** Ops owner is no longer there; Special requests no longer has the two CS fields. `[Owner]`

### User Story 2 - One way to save (Priority: P1)

Staff edit fields on Booking details, Special requests or the Ops and CS boxes, and a sticky bar at the bottom shows "2 unsaved changes · Discard · Save". Leaving the page with unsaved changes asks first.

**Acceptance Scenarios**:
1. **Given** an edit on any record field, **Then** the save bar appears with the count; Save saves all record fields of the booking together. `[Critique]`
2. **Given** unsaved changes, **When** the user navigates away, **Then** they are warned. `[Critique]`
3. Travellers and checklist rows keep saving per row; notes and logs stay add-only.

### User Story 3 - Travellers row with icon actions (Priority: P2)

Each traveller is one row; Save and Delete are icons at the far right. `[Owner]`

**Acceptance Scenarios**:
1. **Given** a traveller row, **Then** a check-mark icon (Save) is disabled until the row changes; a trash icon (Delete) sits after a gap and opens a confirmation dialog. Both have tooltips and screen-reader names ("Save Julie Kowalski"). (UUPM-40, UUPM-35)
2. **Given** a phone, **Then** the icons keep short text labels and are at least 44px. (Critique: buttons are 36px today)
3. Every field label is linked to its input (today the Travellers form has unlabelled inputs, `page.tsx:183-188`, `:203-207`).

### User Story 4 - Safer Booking details (Priority: P2)

**Acceptance Scenarios**:
1. **Given** Route or VT reference is changed, **Then** a warning shows under the field ("Was Camino Francés") and Save asks to confirm old → new. `[Owner]`
2. Trip code and Insightly link are one field: the trip code with an "Open in Insightly" button; the link itself sits behind "Edit link". `[Owner]` (With spec 004, the link fills itself from Insightly.)
3. "PAX count (from Insightly)" reads "Passenger count", hint "As sold in Insightly. Travellers listed: N". `[Owner]`
4. Dates and Price are grouped; rarely used dates (Accommodation requested, Leaving Australia, Date entered in group trip) and the four margin fields sit behind "More dates" and "Margins". `[Critique]`

### User Story 5 - Checklist reads at a glance (Priority: P2)

**Acceptance Scenarios**:
1. Each row: item, status, note, and "Saved 7:02 pm" on the right. Open items first; overdue items get the warning chip used in the header. `[Owner]` review layout, `[Critique]`
2. One status line at the top: "All checklist changes saved · 7:02 pm Sydney", turning to "Saving…" or "Couldn't save, retry". (UUPM-61, UUPM-83)

### User Story 6 - Notes and History you can read (Priority: P3)

**Acceptance Scenarios**:
1. Notes: newest first, filter chips by category, labelled text box, button "Add note", the "can't be edited after saving" warning next to the button. (UUPM-54)
2. Status gets its own box: current status chip and "Change status…" opening a dialog; the reason field shows only for LOST, Abandoned or Suspended.
3. "Delete permanently" moves to an admin-only danger zone at the bottom.
4. History reads as plain sentences grouped by time ("Alex Chen changed Status from Open to Won"), filterable by field, 100 rows then "Load more". With spec 004, changes from Insightly read "Insightly changed …".

### Edge Cases
- Old bookings with "Same hotels as" or "Other VT references" filled: value shown read-only on Special requests until cleared; new bookings never show the field.
- An admin saves dates that break the date rules: see Q2.
- Phone: the 8-tab bar scrolls; the active tab scrolls into view.

## Requirements *(mandatory)*

- **FR-001** `[Owner]` Ops owner moves to the Ops box on Ops and CS.
- **FR-002** `[Owner]` "May we contact the client?" (3 segmented buttons: Yes / No / Not asked) and CS follow-up move to the CS box on Ops and CS.
- **FR-003** `[Owner]` Travellers: Save and Delete as icons at the far right of each row, with accessible names and tooltips; Delete confirms in a dialog (not the browser pop-up).
- **FR-004** `[Owner]` Warning plus confirmation when Route or VT reference changes.
- **FR-005** `[Owner]` Trip code and Insightly link merged into one field.
- **FR-006** `[Owner]` "PAX count (from Insightly)" renamed "Passenger count".
- **FR-007** `[Owner]` "Same hotels as" removed from the form (data kept; shown read-only if filled).
- **FR-008** `[Owner]` Admin date-rule reason field removed from the form (see Q2 for how the override still works).
- **FR-017** `[Owner]` "Other VT references" removed from the form. Existing values (from the sheet import) stay in the database and show read-only on Booking details until cleared; search keeps matching them.
- **FR-009** `[Critique]` One sticky save bar for record fields across Booking details, Special requests and Ops and CS, with Discard and a leave-page warning.
- **FR-010** `[Critique]` Booking details grouped into Trip, People, Dates, Price; rare dates and margins collapsed.
- **FR-011** `[Critique]` Checklist: open items first, overdue chip, one saved-status line.
- **FR-012** `[Critique]` Ops and CS log forms: one line, date defaults to today, newest entries first, labels visible (not placeholder only).
- **FR-013** `[Critique]` Notes: newest first, category filter, visible label, "Add note".
- **FR-014** `[Critique]` History and status: status box with dialog, admin danger zone, history in plain sentences with filter and paging.
- **FR-015** `[Critique]` Buttons, tabs and fields at least 44px tall on phone (today 32–40px).
- **FR-016** `[Critique]` Every form label linked to its input.
- Unchanged (owner: "Remain as is"): all other traveller fields, Trip start date, Trip description, Travel agent, Sales agent (now from User Responsible, spec 004), the dates and price fields, Special requests and Client expectations, Client issues tab.

## Success Criteria *(mandatory)*

- **SC-001**: Each field is edited on exactly one tab (0 fields shown on one tab and edited on another).
- **SC-002**: One save model for record fields; re-run of the critique scores Consistency ≥ 3 and the total ≥ 28/40.
- **SC-003**: Automated check finds 0 unlabelled inputs and 0 phone touch targets under 44px on the booking page.

## Assumptions
- Visual style stays as on `main` at 231c9e6: the 27 Nov re-theme plus the owner's 28 Nov "Liquid Glass + Bento" update (booking profile header tiles, People tile, milestone trail, glass tab bar, month picker; commit ac57d6e). The critique screenshots were taken on that version. New boxes in this spec (Ops, CS, Status, save bar) reuse the same bento tile, chip and glass tokens; no new colours or fonts. The draft theme refinements in PR #14 are not assumed.
- Group-trip handling ("Date entered in group trip", pending verification) is out of scope; the field stays, collapsed.
- Critique runs used local fake data only.

## Open questions
- **Q1** `[Decided]` (owner, 28 Nov): no checklist Save button; one "All changes saved" status line instead (FR-011).
- **Q2** `[Decided]` (owner, 28 Nov): field hidden; when an admin's save breaks a date rule, a dialog asks for the reason (FR-008).
- **Q3** `[Decided]` (owner, 28 Nov): remove "Other VT references" (FR-017).
