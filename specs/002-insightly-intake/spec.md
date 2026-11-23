# 002 Insightly intake

A booking created in Insightly (an Opportunity) appears in the booking tracker without anyone retyping it.

## Decisions (owner, 2026-11-23)
- Trigger: when the Opportunity is created (not at WON). The VT reference is usually empty then and is filled in later by the team.
- Scope: Camino routes only. A route is chosen from the trip-code prefix (Admin > Routes, several prefixes allowed, comma separated). Any other trip is skipped and logged.
- Insightly webhooks are confirmed available on the account.

## How it works
1. An Insightly workflow automation calls `POST /api/insightly?key=<secret>` with the Opportunity record number.
2. The app checks the secret, then reads the full Opportunity, its linked contact and its owner from the Insightly API.
3. The booking is created with one lead traveller, `source = insightly`, `needs_review = true`, and the Insightly record number (unique, so a repeat call never creates a second booking).
4. A note lists anything the team must check. Every call is written to the audit log (created, duplicate, skipped, failed).

## Rules
- FR-I1 One-way only. Nothing is written back to Insightly.
- FR-I2 No secret, no entry: wrong or missing secret returns 401 and does nothing.
- FR-I3 Idempotent: the same record number never creates two bookings.
- FR-I4 Price per person is Insightly's bid amount divided by the PAX count (1 when blank); the note says when that was a guess.
- FR-I5 Sales agent is the Insightly owner matched by email to an app user; if none matches, the first active admin is used and the note says so.
- FR-I6 Margin is not in Insightly and stays blank.
- FR-I7 Imported bookings show "From Insightly: check" until someone marks them reviewed.

## Not in this version
Extra travellers (Insightly only holds the lead contact on the Opportunity), updates after creation, write-back.
