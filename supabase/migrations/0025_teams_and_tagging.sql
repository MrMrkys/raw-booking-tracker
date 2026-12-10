-- Destination teams, tasks linked to bookings, and notes that tag staff.
-- Spec: docs/superpowers/specs/2026-12-10-notification-bell-and-tagging-design.md

alter table app_users add column destinations text[] not null default '{}'
  check (destinations <@ array['camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp']);
-- Everyone starts on every team so nobody loses the ability to be assigned work. Admins untick in Admin > Users.
update app_users set destinations = array['camino', 'uk', 'au', 'nz', 'alps', 'it', 'jp'];

alter table tasks
  add column booking_id uuid references bookings (id) on delete set null,
  add column assigned_at timestamptz not null default now();
create index tasks_booking_idx on tasks (booking_id);
-- touch_tasks off, or every task would look edited today by nobody.
alter table tasks disable trigger touch_tasks;
update tasks set assigned_at = created_at;
alter table tasks enable trigger touch_tasks;

-- Only new assignments are checked, so a task held by someone who left the team can still be finished.
create function check_task_assignee() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from app_users where id = new.assigned_to and active and role is not null and new.destination = any (destinations)) then
    raise exception 'That person is not on the team for this destination';
  end if;
  new.assigned_at := now();
  return new;
end $$;
revoke execute on function check_task_assignee() from public, anon, authenticated;
create trigger task_assignee_new before insert on tasks for each row execute function check_task_assignee();
create trigger task_assignee_changed before update of assigned_to on tasks
  for each row when (old.assigned_to is distinct from new.assigned_to) execute function check_task_assignee();

-- As 0022, plus tasks.
create or replace function follow_booking_destination() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update complaints set destination = new.destination where booking_id = new.id;
  update tasks set destination = new.destination where booking_id = new.id;
  return null;
end $$;

-- Notes cannot be deleted, so a note and the tasks it promises are saved together or not at all.
-- Runs as the caller: row-level security still decides who may write. Returns the booking's destination.
create function add_tagged_note(p_booking uuid, p_category note_category, p_body text, p_people uuid[], p_due date) returns text
language plpgsql security invoker set search_path = public as $$
declare dest text; names text;
begin
  select destination into dest from bookings where id = p_booking;
  if not found then raise exception 'Booking not found'; end if;
  select string_agg('@' || display_name, ', ' order by display_name) into names from app_users where id = any (p_people);
  insert into notes (booking_id, category, body, author_id)
  values (p_booking, p_category, p_body || E'\n\n' || names || ', due ' || to_char(p_due, 'FMDD Mon YYYY'), auth.uid());
  insert into tasks (priority, assigned_by, assigned_to, updated_by, task, due_date, destination, booking_id)
  select 3, auth.uid(), person, auth.uid(), left(p_body, 2000), p_due, dest, p_booking
  from (select distinct unnest(p_people) as person) p;
  return dest;
end $$;
revoke execute on function add_tagged_note(uuid, note_category, text, uuid[], date) from public, anon;
grant execute on function add_tagged_note(uuid, note_category, text, uuid[], date) to authenticated;
