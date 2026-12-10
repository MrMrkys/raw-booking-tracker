# Notification bell and staff tagging (design, approved 10 Dec 2026)

Plan: `docs/superpowers/plans/2026-12-10-notification-bell-and-tagging.md`

## Why
Staff miss work meant for them. A bell on every page shows the tasks assigned to them, and tagging someone in a booking
note gives them a task. Each destination has its own team, so tasks are kept apart by destination.

## Decided by the owner
- Tagging someone in a note creates a task for them.
- Tasks show only while working in their destination. In Camino you never see another destination's tasks.
- Task assignments are separate per destination, because each destination has its own team.
- Anyone may switch to any destination and see its tasks. The app does not lock people to their own team.
- The bell reads from the tasks table. There is no separate notifications inbox.

## Approaches
- **A. Bell reads tasks (chosen).** Smallest build. The bell always matches the Tasks page. Cost: an alert that is not a
  task has to be added separately, and there is no history of past alerts.
- B. Notifications inbox. Keeps a history and takes any kind of alert. Cost: every task change must also update the inbox,
  or the bell shows work that is already finished. Not chosen: every alert asked for so far is a task.

## Goals
- The bell is on every signed-in page and stays current while someone moves around or leaves a page open.
- A note that tags people is saved together with their tasks, or not at all.
- Tasks, the bell, tagging and the dashboard task count all keep to one destination.

## Non-goals
Email or phone alerts; bulletin posts and client issues in the bell; alert history; locking people out of other
destinations; tagging in logs or client issues; editing notes.

## Must not happen
- The bell keeping an unattended screen signed in.
- A permanent note that promises a task which was never created.
- A day-one Tasks page where nobody can be assigned anything.

## Design

### Teams
- `app_users.destinations text[]`, holding destination ids. A column, not a table, so backups cover it without changes.
- Admin > Users: seven tick boxes per person, saved by the existing Save all. Only admins can change them (existing policy).
- **Launch:** everyone who has an account starts on every team, so nothing breaks. An admin then unticks. Until they do,
  assignment is not really separated.
- People who join later start on no team until an admin ticks one.
- Being an admin does not put someone on a team.

### Assigning a task
- The "Assigned to" list shows active people with a role who are on that destination's team.
- The database refuses a task whose assignee is not on its team. It checks new tasks and changes of assignee only, so
  completing or editing an older task still works.
- Someone removed from a team keeps the tasks they already have. The edit form still lists them for those tasks.
- Editing, completing, reopening and deleting are refused unless the task belongs to the destination being worked in.
- If no destination has been chosen, creating a task sends the person to the picker instead of assuming Camino.
- The separation by destination is applied by the app. The database cannot tell which destination someone has open.

### Tagging in a note
```
Category [General v]   Note [ Hotel still unconfirmed, please chase. ]
Needs action from   [ ] Ana   [x] Ben   [ ] Cara
Due date            [ 12 Dec 2026 ]                      [ Add note ]
```
- People are ticked from a list, not typed with @. The list is the team for **the booking's** destination.
- The due date is required when anyone is ticked. Each person ticked gets their own task.
- The task gets the note's text (cut to 2,000 characters), priority 3, and a link to the booking. It is assigned by the
  note's author and belongs to the booking's destination, whichever destination the author has open.
- The saved note ends with a line such as `@Ben, due 12 Dec 2026`. Like the rest of the note, that line is permanent. A
  wrong tag is undone by deleting the task.
- One database function saves the note and its tasks in one step, running with the caller's own permissions.
- The confirmation names the destination: "Note added. Task created in United Kingdom for Ben."

### Link between tasks and bookings
- `tasks.booking_id`, optional, cleared if the booking is deleted.
- The Tasks page shows a "View booking" link on tasks that have one.
- If a booking moves to another destination, its tasks move with it, as client issues already do. The assignee stays, even
  if they are not on the new team.

### The bell
```
(bell) 2     Camino Route
----------------------------------------
NEW      Confirm hotel for A37182
         From Ben, due 12 Dec
OVERDUE  Call transfer company
         From Cara, due 8 Dec
DONE     Ana finished: Send welcome pack
----------------------------------------
See all tasks
```
- **Where:** a round button like the account button. On computers it sits directly above that button, bottom right, clear
  of the save bar. On phones it sits to its left, top right.
- **Number:** my open tasks in the chosen destination. It goes down when tasks are completed, not when the bell is opened.
- **List:** my open tasks in Tasks-page order, then tasks I gave someone else that were completed in the last 7 days.
- **NEW:** assigned since I last opened the bell in that destination. The time is kept in the browser, so a second device
  has its own. `tasks.assigned_at` is set when a task is created or reassigned.
- **Click:** opens the booking's Notes tab if the task has a booking, otherwise the Tasks page.
- **No destination chosen yet:** no number, and the panel says "Pick a destination".
- **Staying current:** layouts do not re-render when the page changes, so the bell fetches `GET /api/bell` on page change,
  when the window regains focus, and every 60 seconds while the tab is visible.
- **Sign-out:** the session check in `src/lib/supabase/proxy.ts` counts every request as activity. `/api/bell` must not
  refresh `last_seen`, the way link prefetches already do not. It still obeys the idle and maximum limits.
- **Errors:** a failed fetch keeps the last list. A sign-in redirect is left to IdleGuard.
- **Accessibility:** the label reads the count; the panel opens, closes and returns focus as the account menu does.

### Dashboard
The Overdue tasks tile always counts the chosen destination, including in the All view, and says which one.

### Help
The Tasks help topic explains the bell, tagging and teams.

## Release order
Apply the migration by hand in Supabase, then deploy the code, then untick teams in Admin > Users.

## Tests
- Database: an off-team assignee is refused on insert and on reassignment; completing a task held by someone off the team
  works; a tagged note with one bad assignee saves neither note nor tasks; a moved booking takes its tasks; deleting a
  booking keeps its tasks.
- Logic: the bell's list, count and NEW/OVERDUE/DONE labels.
- Session: `/api/bell` does not refresh `last_seen`.
- Browser: the bell stays while changing pages; a UK task does not show in Camino.

## My calls, for the owner to check
1. Everyone starts on every team at launch.
2. Tagging is tick boxes, not typing @.
3. Tagged tasks get priority 3.
4. DONE items show for 7 days.
5. The bell sits above the account button on computers.
6. Tasks follow a booking that changes destination.

## Left to the builder
File layout, names, the migration number and icon choice.
