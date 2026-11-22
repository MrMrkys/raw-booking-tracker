-- Row Level Security. Today every role may read and write all booking data (owner decision);
-- the Admin-only actions and the append-only tables are what these policies enforce.

alter table app_users enable row level security;
alter table role_permissions enable row level security;
alter table routes enable row level security;
alter table group_trips enable row level security;
alter table import_batches enable row level security;
alter table bookings enable row level security;
alter table travellers enable row level security;
alter table checklist_items enable row level security;
alter table notes enable row level security;
alter table log_entries enable row level security;
alter table addons enable row level security;
alter table change_history enable row level security;
alter table audit_events enable row level security;

-- A user can always read their own row, so a role-less user gets the "no access" screen (US1.5).
create policy app_users_read on app_users for select using (id = auth.uid() or can('bookings.read'));
create policy app_users_admin on app_users for update using (can('admin.users')) with check (can('admin.users'));

create policy role_permissions_admin on role_permissions for all using (can('admin.users')) with check (can('admin.users'));

create policy routes_read on routes for select using (can('bookings.read'));
create policy routes_admin on routes for all using (can('admin.routes')) with check (can('admin.routes'));

create policy groups_read on group_trips for select using (can('bookings.read'));
create policy groups_write on group_trips for insert with check (can('bookings.write'));
create policy groups_update on group_trips for update using (can('bookings.write')) with check (can('bookings.write'));
create policy groups_delete on group_trips for delete using (can('admin.delete'));

create policy batches_admin on import_batches for all using (can('admin.import')) with check (can('admin.import'));

create policy bookings_read on bookings for select using (can('bookings.read'));
create policy bookings_insert on bookings for insert with check (can('bookings.write'));
create policy bookings_update on bookings for update using (can('bookings.write')) with check (can('bookings.write'));
-- FR-016 / FR-098: permanent delete is Admin-only; undoing an import deletes that batch's bookings.
create policy bookings_delete on bookings for delete
  using (can('admin.delete') or (can('admin.import') and import_batch_id is not null));

create policy travellers_read on travellers for select using (can('bookings.read'));
create policy travellers_write on travellers for all using (can('bookings.write')) with check (can('bookings.write'));

create policy checklist_read on checklist_items for select using (can('bookings.read'));
create policy checklist_insert on checklist_items for insert with check (can('bookings.write')); -- lets import upsert in one call
create policy checklist_update on checklist_items for update using (can('bookings.write')) with check (can('bookings.write'));

create policy addons_read on addons for select using (can('bookings.read'));
create policy addons_write on addons for all using (can('bookings.write')) with check (can('bookings.write'));

-- Notes and logs are append-only (FR-040): no update or delete policy exists.
create policy notes_read on notes for select using (can('bookings.read'));
create policy notes_insert on notes for insert with check (can('bookings.write') and author_id = auth.uid());
create policy log_read on log_entries for select using (can('bookings.read'));
create policy log_insert on log_entries for insert with check (can('bookings.write') and author_id = auth.uid());

create policy history_read on change_history for select using (can('bookings.read'));
create policy audit_read on audit_events for select using (can('admin.audit'));

-- Belt and braces: these tables are written only by triggers and log_event().
revoke insert, update, delete, truncate on change_history, audit_events from anon, authenticated;
revoke update, delete, truncate on notes, log_entries from anon, authenticated;
revoke all on app_users from anon;
