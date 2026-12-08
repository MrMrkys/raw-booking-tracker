# Feature Specification: Insightly Booking Sync

**Feature Branch**: `004-insightly-sync`

**Created**: 2026-11-28

**Status**: Approved by owner 28 Nov 2026 (spec only, nothing built)

**Input**: User description: "Automate the information being added on the booking tracker, talking to Insightly by webhook or API calls, to reduce manual tracking by staff. Use the attached field mapping (`Insightly_Mapping.xlsx`) for where each booking-tracker field comes from in Insightly."

> Builds on `specs/002-insightly-intake` (bookings are created from Insightly today) and unblocks FR-I10, FR-I13 and FR-I14 there. Field names below were checked against the live Insightly schema (read only) on 28 Nov 2026.
>
> Tags: `[Decided]` owner decision already recorded, `[Proposed]` Claude's pick from the brainstorm (all confirmed by the owner on 28 Nov 2026), `[NEEDS CLARIFICATION]` only the owner can answer.

## Why

Today Insightly only *creates* a booking. After that, every change in Insightly (VT reference, trip date, price, room type, special requests, WON/LOST) has to be retyped in the tracker by hand. Staff keep two systems in step, and the tracker drifts. The goal is that anything Insightly already knows reaches the tracker on its own, so staff only type what Insightly does not hold (checklist, Ops, CS, notes, extra travellers, margins).

## Decisions already made (owner, 27 Nov 2026)

- `[Decided]` Insightly wins on the fields it owns; the app wins on everything else (checklist, notes, Ops, CS, extra travellers). Every overwrite shows in the booking's change history.
- `[Decided]` (replaced 1 Dec 2026) Only walks starting on or after 1 Jan 2027 are tracked. Earlier walks are ignored by the webhook and the sweep, for new bookings and updates alike, Open or WON. A blank Trip Start Date is never guessed: a new opportunity is skipped (logged), an existing booking keeps its date and is flagged.
- `[Decided]` A LOST, Abandoned or Suspended opportunity never creates a booking.
- `[Decided]` WON means the deposit is paid.
- `[Decided]` One-way: nothing is written back to Insightly.

## Brainstorm: approaches considered

| Approach | How | Trade-off |
|---|---|---|
| A. Webhook only (extend today's) | Same Insightly workflow, the app updates the booking instead of refusing a duplicate | Simplest. Misses edits to the **contact** (dietary needs, name), which do not fire the opportunity workflow, and any call that fails. |
| **B. Webhook + catch-up sweep** `[Proposed]` | Webhook as today for speed; a scheduled job asks Insightly for opportunities and contacts changed since the last sweep and applies them through the same code | Near-real-time, plus self-healing. One more scheduled job and a few hundred API calls a day at most. |
| C. Polling only | Scheduled job only, webhook removed | Fewer moving parts in Insightly, but changes arrive late and every run reads more. |

B is proposed because it keeps what already works, catches contact edits, and recovers from missed calls without anyone noticing.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Insightly changes update the booking (Priority: P1) 🎯 MVP

A salesperson edits an opportunity in Insightly (for example adds the VT reference, changes the trip start date, or updates special requests). Within a few minutes the booking in the tracker shows the new value, and its history says the change came from Insightly.

**Why this priority**: This is the manual retyping the feature exists to remove.

**Independent Test**: Edit one mapped field on a test opportunity (dry-run mode against a copy, never production), call the intake, and check the booking value and its history row.

**Acceptance Scenarios**:

1. **Given** a booking linked to opportunity 123, **When** the VT reference is added in Insightly, **Then** the booking shows it and the history row shows old value, new value and "Insightly" as the source.
2. **Given** staff typed a travel agent name and Insightly's field is blank, **When** the opportunity is saved, **Then** the staff value stays (a blank never wipes app data).
3. **Given** the same webhook arrives twice, **When** nothing changed, **Then** no history rows are written.
4. **Given** an app-owned field (checklist, Ops owner, notes, CS follow-up, extra travellers), **When** Insightly changes anything, **Then** that field is never touched.

---

### User Story 2 - Status follows Insightly, including LOST, Abandoned, Suspended (Priority: P1)

When an opportunity becomes WON, LOST, Abandoned or Suspended in Insightly, the booking status changes to match, so cancelled trips stop showing as live work.

**Why this priority**: Without it, lost bookings stay on the dashboard and in Ops workloads.

**Independent Test**: Change a test opportunity's state; the booking status and history follow.

**Acceptance Scenarios**:

1. **Given** an Open booking, **When** the opportunity becomes WON, **Then** status is WON and, if the deposit date is blank, it is set to the WON date (see FR-012).
2. **Given** a WON booking, **When** the opportunity becomes LOST, Abandoned or Suspended, **Then** status changes, the booking is kept (never deleted) and a note records the Insightly state reason.
3. **Given** a LOST opportunity with no booking, **When** the webhook fires, **Then** nothing is created (unchanged rule).

---

### User Story 3 - Contact details reach the lead traveller (Priority: P2)

The lead traveller's name and dietary requirements come from the Insightly contact linked to the opportunity, and stay up to date when the contact is edited.

**Why this priority**: Dietary data matters for Ops, but it changes less often than opportunity fields.

**Independent Test**: Edit the contact's dietary details; after the next sweep the lead traveller shows them.

**Acceptance Scenarios**:

1. **Given** a contact with first name "Ana" and last name "Cruz", **When** the booking is created or synced, **Then** the lead traveller is Ana / Cruz (Insightly holds them as separate fields, so no splitting is needed).
2. **Given** staff added three more travellers, **When** the contact changes, **Then** only the lead traveller is updated.

---

### User Story 4 - Nothing is missed (Priority: P2)

If a webhook call fails or Insightly never sends it, the catch-up sweep still applies the change, and admins can see what each sweep did.

**Independent Test**: Make a change with the webhook switched off; the next sweep applies it and writes an audit row.

**Acceptance Scenarios**:

1. **Given** a change made while the app was down, **When** the next sweep runs, **Then** the booking is updated.
2. **Given** a sweep, **When** it finishes, **Then** an audit row records how many opportunities were checked, updated, skipped and failed.

---

### User Story 5 - Staff can see which values come from Insightly (Priority: P3)

On the booking page, fields filled by Insightly are marked with an "Insightly" badge and an "Edit in Insightly" link. Staff cannot change them; admins can (owner, 28 Nov), and an admin edit is never sent to Insightly.

**Acceptance Scenarios**:

1. **Given** Insightly has a trip start date, **When** a non-admin opens Booking details, **Then** the field is read-only with the Insightly mark and link.
3. **Given** an admin changed the trip start date in the app, **When** Insightly is saved with the trip start date unchanged, **Then** the admin's value stays. **When** Insightly's trip start date later changes, **Then** Insightly's new value wins and history shows it.
2. **Given** Insightly's travel agent is blank, **When** staff open the field, **Then** it is editable as today.

### Edge Cases

- Opportunity's trip code changes to a non-Camino prefix: booking is kept, flagged for review, route not changed automatically. `[Decided]`
- Opportunity goes from WON back to Open (owner: should never happen): status follows Insightly, the deposit date already set is kept, and the booking is flagged for review. `[Decided]`
- An opportunity for a walk before 2027 whose booking already exists: the update is skipped and logged (owner, 1 Dec 2026). `[Decided]`
- Date in the opportunity name (e.g. `2027.03.30`) differs from Trip Start Date: booking is flagged for review (mapping note).
- An existing booking (one of the 236 from the sheets) has no Insightly number but the same VT reference arrives: link it to the opportunity and flag for review instead of refusing it as a duplicate `[Proposed]`.
- Two bookings would end up with the same VT reference: update refused for that field, flagged for review.
- Insightly API down or rate-limited: webhook returns an error and is logged; the sweep retries next run.
- Deposit or balance amount is text in Insightly (`"$1,234.00"`, blank, or words): unreadable values leave the price untouched and are flagged.
- Contact linked to several opportunities: each linked booking's lead traveller is updated.
- Booking deleted in the app: Insightly updates do not recreate it unless the opportunity is new (unchanged idempotency rule).

## Requirements *(mandatory)*

### Functional Requirements

**Sync**
- **FR-001**: The webhook MUST update an existing booking linked to the opportunity, instead of returning "duplicate" (replaces FR-I10 "planned").
- **FR-002**: A scheduled catch-up sweep MUST read opportunities and contacts changed in Insightly since the last successful sweep and apply them through the same mapping as the webhook. `[Proposed]` frequency: every 3 hours if the hosting plan allows, otherwise nightly.
- **FR-003**: Applying the same Insightly data twice MUST change nothing and write no history.
- **FR-004**: The Insightly workflow criteria MUST include LOST, Abandoned and Suspended (FR-I14). This is a setting change in Insightly made by the owner.
- **FR-005**: The sync MUST stay read-only towards Insightly.

**Ownership and conflicts**
- **FR-006**: Only the Insightly-owned fields in the mapping table below MAY be changed by the sync.
- **FR-007**: A blank Insightly value MUST NOT clear an app value. `[Proposed]`
- **FR-008**: Every value the sync changes MUST appear in the booking's change history with old value, new value, time and source "Insightly".
- **FR-009**: Insightly-owned fields that hold an Insightly value MUST be read-only for non-admins, with an "Edit in Insightly" link; when Insightly is blank, staff may edit them. Admins MAY edit them; the edit stays in the app only (not written to Insightly; write-back is a possible later option). `[Decided]`
- **FR-009a**: The sync MUST overwrite an Insightly-owned field only when Insightly's value for it has changed since the last sync, so an admin's edit is kept until Insightly itself changes that field. (Claude's call, needed to make FR-009 work: the app remembers the last value it received from Insightly for each field.)
- **FR-010**: When a synced change looks wrong (route change, date mismatch, VT clash, unreadable amount), the booking MUST be flagged "From Insightly: check" with a note saying why.

**Status**
- **FR-011**: Booking status MUST follow Insightly Current State (OPEN, WON, LOST, SUSPENDED, ABANDONED) on every update. A booking is never deleted by the sync.
- **FR-012a**: LOST, Abandoned and Suspended bookings MUST stay in the bookings list with their status and MUST NOT count on the dashboard or in Ops workloads. `[Decided]`
- **FR-012**: When the state becomes WON and the deposit date is blank, the deposit date MUST be set to Insightly's Actual Close Date (the date it became WON). Staff can correct it. `[Proposed]` (Insightly's API does not expose a deposit-paid date; the Xero tab is not readable.)

**Lead traveller**
- **FR-013**: The lead traveller's first name, surname, dietary requirements and medical details MUST come from the linked contact, and room type and bike height from the opportunity. Other travellers stay app-owned. `[Decided]`

**New field**
- **FR-014**: The booking MUST store the Opportunity Name and the bookings list search MUST match it.

**Admin visibility**
- **FR-015**: Each webhook call and each sweep MUST write an audit row (checked, updated, skipped, failed, with reasons), and Admin MUST be able to see the last sweep's time and result.

**Instant save (mapping note "auto update when changing the status")**
- **FR-016**: App created, Transfers, Bags and Hotel reservation (checklist) and the traveller's Dietary and medical field MUST save the moment their value changes, with no Save button. The four checklist items already autosave (since 27 Nov); Dietary and medical is new (saves when the field loses focus). When the lead traveller's value comes from Insightly it follows FR-009 (read-only except for admins).

### Field mapping (from `Insightly_Mapping.xlsx`, checked against the live schema)

Insightly-owned (synced on create **and** update):

| Booking tracker field | Insightly field (API name) | Object | Rule |
|---|---|---|---|
| Trip code | Trip Code (`OPPORTUNITY_FIELD_23`), else first part of Opportunity Name | Opportunity | As today |
| VT reference | VT reference (`VT_reference__c`, then `VT_reference___c`) | Opportunity | Must stay unique |
| Trip start date | Trip Start Date (`OPPORTUNITY_FIELD_3`) | Opportunity | Flag if it differs from the date in the name |
| Trip end date *(new)* | Return / End date (`OPPORTUNITY_FIELD_24`) | Opportunity | Not copied if before the start date; flagged |
| Trip description | Description (`OPPORTUNITY_DETAILS`) | Opportunity | `[Decided]` replaces today's rule (route part of the name) |
| Opportunity name *(new)* | Opportunity Name (`OPPORTUNITY_NAME`) | Opportunity | Stored and searchable |
| Status | Current State (`OPPORTUNITY_STATE`) | Opportunity | FR-011 |
| Date booked (renamed from "Booked") | Booking (Signup) Date (`OPPORTUNITY_FIELD_25`), else Opportunity Created (`DATE_CREATED_UTC`) | Opportunity | `[Decided]` as today |
| Deposit paid | Actual Close Date (`ACTUAL_CLOSE_DATE`) when WON, only if blank | Opportunity | FR-012 |
| Sale price per person | (Deposit Amount `OPPORTUNITY_FIELD_34` + Booking Balance Amount `OPPORTUNITY_FIELD_35`) ÷ PAX count | Opportunity | `[Proposed]` both are text fields; replaces today's Bid Amount |
| Discount per person | Discount Amount (`DiscountAmount__c`), **not divided** | Opportunity | `[Decided]` already per passenger; changes today's rule (divided by PAX) |
| PAX count (reword to "Passenger count") | PAX Count (`PAX_Count__c`) | Opportunity | As today |
| Leaving Australia (if early) | Depart Home Country Date (`OPPORTUNITY_FIELD_11`) | Opportunity | New |
| Travel agent | Travel Agency (`Agent__c`, name of linked record), else Agent Name (`OPPORTUNITY_FIELD_15`) | Opportunity | |
| Sales agent | User Responsible (`RESPONSIBLE_USER_ID`) matched by email | Opportunity | Changes today's Owner-first rule (UI tab sheet) |
| Special requests | Special Requests (`Special_Requests__c`) | Opportunity | |
| Client expectations | Customer Expectations / Interest (`Customer_Expectations__c`) | Opportunity | |
| Lead traveller room | Room Type (`Room_Type__c`: Double, Twin, Single, Solo) | Opportunity | Lead traveller only |
| Lead traveller bike height | Height (cm) / Requested Bike Size (`OPPORTUNITY_FIELD_33`) | Opportunity | Lead traveller only |
| Lead traveller first name / surname | First Name / Last Name (`FIRST_NAME`, `LAST_NAME`) | Contact | Separate fields exist, no split needed |
| Lead traveller dietary and medical | Dietary Requirements (`CONTACT_FIELD_12`) + details (`CONTACT_FIELD_43`); Allergies (`CONTACT_FIELD_31`/`_40`); Asthma, diabetes or epilepsy (`CONTACT_FIELD_34`/`_4`); High blood pressure / heart (`CONTACT_FIELD_33`/`_38`); Regular medication (`CONTACT_FIELD_32`/`_45`); Significant illness or hospitalisation (`CONTACT_FIELD_30`/`_44`) | Contact | `[Decided]` one text, one line per item answered "Yes" or with details, e.g. `Dietary: Vegetarian, no mushrooms` / `Allergies: penicillin` |

App-owned (never touched by the sync): checklist (Docs, App, Transfers, Bags, Hotel reservation), Ops owner and Ops log, CS contact / follow-up / add-ons, notes, client issues, extra travellers, welcome letter, paid in full, pack mailed, app and PDF sent, accommodation requested, net price (calculated), all margins, finance placeholders.

### Key Entities

- **Booking**: gains Opportunity Name and, per field, whether its current value came from Insightly.
- **Sync run**: one webhook call or sweep; time, trigger, counts, errors. Stored in the audit log.
- **Change history row**: gains a source (staff user or Insightly).

## Success Criteria *(mandatory)*

- **SC-001**: A change to any Insightly-owned field shows in the tracker within 5 minutes via webhook, and within one sweep interval at worst.
- **SC-002**: In a two-week pilot, staff retype no Insightly-owned field by hand (measured from change history: staff edits on those fields ≈ 0).
- **SC-003**: No app-owned field is ever changed by the sync (0 history rows with source Insightly on those fields).
- **SC-004**: Every LOST, Abandoned or Suspended opportunity with a booking shows the matching status by the next sweep.

## Assumptions

- Insightly's REST API (v3.1) and the existing API key are used; no new Insightly plan or add-on is needed.
- Medical details are health data. They are visible to everyone who can open the booking (same as today's Dietary and medical field); the data rules document (NFR-001) must cover them.
- The UI-tab comments in the second sheet (moving Ops owner and CS fields into their own boxes, removing "Same hotels as" and the admin date-rule reason, merging Trip code with the Insightly link, traveller icon buttons, checklist save button) are a separate UI spec, except the two that touch synced data: "Sales agent = User Responsible" and "PAX count → Passenger count".
- Finance placeholders (Total Sales Price AUD SE, Margin, Date, Notes) are out of scope.
- Testing never writes to production Supabase or Insightly: unit tests on the mapping, dry-run on the intake, and a test database for anything that writes.

## Owner answers, 28 Nov 2026 (assumption review)

1. Date booked: Booking (Signup) Date, else Opportunity Created. 2. Trip description: Insightly Description. 3. Discount: already per passenger, not divided. 4. Updates apply to existing bookings whatever their age. 5. LOST, Abandoned, Suspended stay in the list, off the dashboard and Ops workloads. 6. Room, bike height, dietary go to the lead traveller only. 7. Medical details are synced too. 8. Admins can edit Insightly fields in the app; not written back for now. 9. Non-Camino trip code: keep and flag. 10. WON back to Open: keep the deposit date and flag.

## Open questions

- **Q1** `[Decided]` (owner, 28 Nov): "auto update when changing the status" means the value saves the moment it is changed, with no Save button. See FR-016.
- **Q2** `[Decided]` (owner, 28 Nov): Deposit + Balance is the price of the whole booking; divide by the passenger count.
- **Q3** `[Decided]` (owner, 28 Nov): all `[Proposed]` items confirmed: approach B, read-only Insightly fields (FR-009), blank never clears (FR-007), deposit date from WON date (FR-012), linking legacy bookings by VT reference.
