# 003 Client issues, destination bulletin, task tracking

**Status (27 Nov 2026):** `[Done]` all three are built and live. Items marked `[Changed]` differ from the first version of this spec.

- Complaints `[Done]`: linked to a booking (picked by VT ref/client name); client name, contact date, channel (Phone/Email/In person), summary, resolved date, handled by (any active app user). Shown on the Complaints page and the booking's Issues tab. Open = no resolved date. Add and edit happen in a pop-up window; saving returns to the same filtered page.
- Bulletin `[Done]`: any staff member posts/edits/deletes; date range (with year), place, message, route label, type (Blackout/Avoid/Book early/Info). Edits and deletes are audited. Upcoming and past entries separated. Add and edit use a pop-up window. Destination-aware (sample 2027 dates seeded).
- Tasks `[Done]` `[Changed]`: priority 1 Urgent and Important, 2 Time Sensitive but Less Important, 3 Important but Not Time Sensitive, 4 Not Urgent. Statuses are now **Ongoing, Overdue, Completed** (the first version had Done, OG and !). Old "problem" tasks are shown as Ongoing; Overdue is automatic when the due date has passed and the task is not Completed. Assigned by / to = any active app user. Everyone sees all. Cards for "Assigned to me" and "All tasks"; edit and add in a pop-up; actions are icons with hover labels in a right-hand Actions column; delete asks for confirmation.
- Assumptions: sample bulletin dates seeded for 2027 (Easter set to 28 Mar 2027); route tag is free text with presets.
- Not built (possible ideas, not requested): bulk actions on tasks, due-date reminders, notifications.
