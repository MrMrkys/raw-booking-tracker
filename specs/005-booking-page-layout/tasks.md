---
description: "Task list for Booking Page Layout"
---

# Tasks: Booking Page Layout

**Input**: `/specs/005-booking-page-layout/` (spec.md, plan.md)

## Phase 1: Setup
- [x] T001 Owner answered Q1 to Q3 (28 Nov 2026)
- [ ] T002 [P] Playwright check on the local mock: labels linked, phone targets ≥ 44px (fails today) in `e2e/booking-layout.spec.ts`

## Phase 2: Foundational
- [ ] T003 `SaveBar` + shared record form across tabs, Discard, leave-page warning (FR-009)
- [ ] T004 [P] Phone sizing for `.btn`, `.input`, tabs (FR-015)

## Phase 3: US1 Ops and CS boxes (P1) 🎯
- [ ] T005 [US1] Move Ops owner to Ops box (FR-001)
- [ ] T006 [US1] Move contact permission (segmented) and CS follow-up to CS box; banner (FR-002)
- [ ] T007 [US1] One-line log forms, newest first, visible labels; Add-ons into Ops box (FR-012)

## Phase 4: US2 One save model (P1)
- [ ] T008 [US2] Remove per-tab Save buttons on Booking details and Special requests; save bar only

## Phase 5: US3 Travellers (P2)
- [ ] T009 [US3] Linked labels, icon Save/Delete with names and tooltips, delete dialog (FR-003, FR-016)

## Phase 6: US4 Booking details (P2)
- [ ] T010 [US4] Route and VT change warning + confirm (FR-004)
- [ ] T011 [P] [US4] Trip code + Open in Insightly + Edit link (FR-005); Passenger count (FR-006)
- [ ] T012 [US4] Remove Same hotels as (read-only if filled) (FR-007); override reason → dialog per Q2 (FR-008)
- [ ] T013 [US4] Group sections, collapse More dates and Margins (FR-010); remove Other VT references, read-only if filled (FR-017)

## Phase 7: US5 Checklist (P2)
- [ ] T014 [US5] Open first, overdue chip, top saved-status line (FR-011)

## Phase 8: US6 Notes and History (P3)
- [ ] T015 [P] [US6] Notes: newest first, filter chips, label, Add note (FR-013)
- [ ] T016 [US6] Status box + dialog, admin danger zone (FR-014)
- [ ] T017 [US6] `history-text.ts` plain sentences, filter, paging (FR-014)

## Phase 9: Polish
- [ ] T018 Re-run Impeccable critique on the mock; target ≥ 28/40 (SC-002)
- [ ] T019 Update HANDOFF.md and specs/NOTES.md
