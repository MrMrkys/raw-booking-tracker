# 002 Insightly intake

**Status (27 Nov 2026):** `[Done]` built and deployed; `[Partly]` live testing under way. A booking created in Insightly (an Opportunity) appears in the booking tracker without anyone retyping it.

## Decisions (owner, 2026-11-23)
- Trigger: when the Opportunity is created (not at WON). The VT reference is usually empty then and is filled in later by the team. `[Partly]` The Insightly workflow built on 27 Nov fires on every edit of an OPEN or WON opportunity, not only on creation (see Open items).
- Scope: Camino routes only. A route is chosen from the trip-code prefix (Admin > Routes, several prefixes allowed, comma separated). Any other trip is skipped and logged. `[Done]`
- Insightly webhooks are confirmed available on the account. `[Done]`

## How it works `[Done]`
1. An Insightly workflow (Booking Tracker, with a webhook action) calls `POST /api/insightly?key=<secret>`. The call carries the Opportunity number.
2. The app checks the secret, then reads the full Opportunity, its linked contact and its owner from the Insightly API.
3. The booking is created with one lead traveller, `source = insightly`, `needs_review = true`, and the Insightly record number (unique, so a repeat call never creates a second booking).
4. A note lists anything the team must check. Every processed call is written to the audit log (created, duplicate, skipped, failed, dry run). A call with no opportunity number is logged with only the field names it contained.

## Rules
- FR-I1 `[Done]` One-way only. Nothing is written back to Insightly.
- FR-I2 `[Done]` No secret, no entry: wrong or missing secret returns 401 and does nothing. The secret is only accepted by POST; there is no browser (GET) route.
- FR-I3 `[Done]` Idempotent: the same record number never creates two bookings.
- FR-I4 `[Done]` Price per person is Insightly's bid amount divided by the PAX count (1 when blank); the note says when that was a guess.
- FR-I5 `[Done]` Sales agent is the Insightly owner matched by email to an app user; if none matches, the first active admin is used and the note says so. (Seen in testing: owner marketingteam@ is not an app user, so it falls back.)
- FR-I6 `[Done]` Margin is not in Insightly and stays blank.
- FR-I7 `[Done]` Imported bookings show "From Insightly: check" until someone marks them reviewed.
- FR-I8 `[Done]` The trip code comes from the Insightly trip-code field; when that is empty (hand-made opportunities), the first part of the opportunity name is used (added 27 Nov).
- FR-I9 `[Done]` The opportunity number is found in any payload shape Insightly sends (flat, nested, list, any key case).

## Merged decisions (27 Nov, revised specs.md)
- FR-I10 `[Planned]` Insightly is the only way bookings arrive (Import removed from the app 27 Nov). Webhook keeps firing on edits and the app updates the existing booking. Waits for the field mapping (FR-I13).
- FR-I11 `[Done]` _new bookings take the opportunity state; a closed (LOST, Abandoned, Suspended) opportunity never creates a booking; updates to existing bookings come with FR-I10_ Booking status follows Insightly Current State: Open, WON, LOST, Abandoned, Suspended. WON is used only once the client paid the deposit, otherwise Open.
- FR-I12 `[Planned]` The VT reference is not needed at creation; it is filled once the opportunity becomes WON.
- FR-I13 `[Partly]` Conflict rule decided 27 Nov: Insightly wins on the fields it owns, the app wins on checklist, notes, Ops and travellers, and every overwrite shows in the change history. Which fields Insightly owns is still open: the owner is mapping the Insightly fields first.
- FR-I14 `[Planned]` Workflow criteria must also include LOST, Abandoned and Suspended, otherwise those states never reach the app.
- FR-I15 `[Done]` The intake stores Insightly's PAX count; the booking page warns when it differs from the traveller list. Staff can edit the PAX count on the Booking tab.
- Each non-Camino route later gets its own tables; Camino tables stay as they are.

## Setup (names only, never values)
Vercel Production variables: `INSIGHTLY_API_KEY`, `INSIGHTLY_WEBHOOK_SECRET`, `APP_SERVICE_ROLE_KEY` (the intake uses it first, then `SUPABASE_SERVICE_ROLE_KEY`, which the Supabase integration manages and points at an old project). Optional: `INSIGHTLY_API_URL`, `INSIGHTLY_CRM_URL` (default region na1, which matches the account).
Insightly: Workflow "Booking Tracker", criteria "Current State equal to WON or OPEN", action "Fire WebHook" to `https://raw-booking-tracker.vercel.app/api/insightly?key=<secret>`. The Insightly webhook form cannot send headers or a custom body, so the secret travels in the address. A separate Vuetrip webhook exists in the same account and must not be changed.

## Test log
- 45288880 (dry run before the workflow existed): mapped correctly, nothing created.
- 45540365: Norwegian trip (NOS110), outside the Camino routes, would be skipped. Not sent.
- 45753867: webhook not received (workflow not firing at the time).
- 45753872: webhook received, first skipped because the trip-code field was empty; fix deployed (FR-I8); waiting for the re-trigger.

## Open items
- `[Pending]` First successful live booking from the webhook, then check the intake log.
- `[Done]` Old opportunities: any opportunity whose walk (trip start) is in **2027 or later** always comes in, whatever its age (owner rule 27 Nov). For earlier walks, the app skips (and audits) an **Open** opportunity created more than 30 days ago, so the workflow can keep firing on edits. WON opportunities always come in (found 27 Nov with opportunity 45634287, a paid booking created 23 Oct that was not in the app). A VT reference already in the app is refused as a duplicate.
- `[Pending]` Real sales agents: Insightly owners must exist as app users, or the booking goes to a fallback admin.
- `[Pending]` Replace the webhook secret with one only the owner has seen (earlier values were shown in chat).
- Rotating the secret later means changing both Vercel and the Insightly webhook address.

## Not in this version
Extra travellers (Insightly only holds the lead contact on the Opportunity), updates after creation, write-back.
