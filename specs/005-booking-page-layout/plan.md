# Implementation Plan: Booking Page Layout

**Branch**: `005-booking-page-layout` | **Date**: 2026-11-28 | **Spec**: [spec.md](./spec.md)

## Summary
Rearrange the booking page so each team edits its fields in one box, move to one save model for record fields, and fix the accessibility and touch-size findings. No database change; `same_hotels_as`, `override_reason` and `extra_vt_refs` stay in the schema.

## Technical Context
**Language/Version**: TypeScript, Next.js 16, existing components
**Storage**: no migration needed
**Testing**: Vitest for form logic; Playwright booking-page check (labels, 44px targets) against the local mock (`/mnt/project-files/design/mock/`), never production
**Constraints**: keep the stale-edit guard (`expected`, page.tsx:215) and the error-opens-tab behaviour (Tabs.tsx:35-39)

## Constitution Check
No constitution file. Project rules: branch + PR, design checks on fake data only, history for every change. ✅

## Design
1. **Shared booking form** (`BookingForm.tsx`, `page.tsx:214-220`): extend the one form to the Ops and CS record fields (ops owner, may_contact, cs_followup) with `form=` attributes so fields on any tab belong to it. Add `SaveBar` component: tracks dirty fields, shows count, Discard (reset), Save; `beforeunload` warning when dirty.
2. **Ops and CS tab** (`page.tsx` Ops and CS section): two boxes. Ops: owner select, log (one-line add, newest first), add-ons. CS: Do-not-contact banner, segmented contact permission, follow-up textarea, contact log.
3. **BookingFields.tsx**: remove Ops owner, Same hotels as (read-only display if filled), override reason; group Trip / People / Dates / Price; `<details>` for More dates and Margins; Trip code + "Open in Insightly" button + "Edit link" disclosure; Passenger count label and hint; Route and VT change warnings + confirm dialog on submit.
4. **Date override (Q2)**: server action returns `{ error: 'date_rule', rules }` for admins; client shows a dialog collecting `override_reason`, then resubmits.
5. **Travellers** (`page.tsx:183-208`): grid row, `htmlFor`/`id` on labels, icon buttons via `IconActions.tsx`, delete dialog via `Modal.tsx`; lead passenger as a radio-style control.
6. **Checklist** (`BookingBits.tsx`): sort open first, overdue chip, top status line fed by the autosave events, saved time right-aligned.
7. **Notes**: order desc, category chips, label, button rename.
8. **History and status**: status box + dialog; danger zone; history sentence formatter (field labels map, "Insightly" author from spec 004 `source`), field filter, paging by 100.
9. **Sizing**: `.btn`, `.input`, tab buttons min-height 44px under the phone breakpoint (globals.css).

## Project Structure
```text
specs/005-booking-page-layout/{spec,plan,tasks}.md
src/app/(app)/bookings/[id]/page.tsx
src/components/{BookingFields,BookingForm,BookingBits,Tabs,IconActions,Modal}.tsx
src/components/SaveBar.tsx            # new
src/lib/history-text.ts               # new: plain-language history lines
src/app/globals.css
e2e/booking-layout.spec.ts            # new, mock data only
```

## Order with spec 004
Independent. If 005 ships first, spec 004's Insightly badges attach to the new layout; if 004 ships first, 005 keeps its badges.
