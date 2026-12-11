# CS Desk: completed tasks, dates, Triage status, productivity cards (design, approved, 11 Dec 2026)

**Why:** staff cannot easily see or undo completed tasks, and Triage treats any note as a resolution, so nobody can trust "open".

## Approaches (Triage)
- A. Tidy the screen only: notes would still close issues.
- **B. Real status (chosen by the owner):** Open or Resolved, with who and when.
- C. Stages with a history: more for staff to keep up to date.

## Design
- **Daily tasks:** a Completed pill, latest due date first; "Move back to To do" on each completed row, with a confirmation.
  From and To date boxes beside the pills filter by due date. From Today or Overdue they switch to All dates.
- **Triage:** Mark resolved and Reopen buttons. Notes no longer change the status. The database stamps who and when.
  Issues already resolved stay so, with no name or date. A sheet upload still reads "has a resolution" as resolved.
  Newest first; the Raised heading switches the order.
- **Daily productivity:** cards Today, Yesterday, Last 7 days, This month (Manila days) filter the list; clicking again
  clears. Cards follow the chosen person; the staff pills follow the chosen dates.

**Limit:** putting back a task completed in the old sheet keeps its imported Notification log row.
**Migration:** 0029, applied before the deploy.
