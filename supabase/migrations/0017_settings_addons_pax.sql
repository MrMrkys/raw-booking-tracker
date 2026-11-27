-- Owner decisions of 27 Nov 2026: admin-editable "Needs attention" lead times (FR-024, A6), an admin-managed add-on
-- list (FR-064), and the Insightly PAX count kept next to the traveller list with a warning when they differ (FR-I15).

insert into role_permissions (role, permission) values ('admin', 'admin.settings') on conflict do nothing;

-- Lead times: days before trip start when a missing item starts to count as due. A missing row means the default in code.
create table lead_times (
  item text primary key check (item ~ '^[a-z_]+$'),
  days int not null check (days between 0 and 365),
  updated_by uuid default auth.uid() references app_users (id),
  updated_at timestamptz not null default now()
);
alter table lead_times enable row level security;
create policy lead_times_read on lead_times for select using (can('bookings.read'));
create policy lead_times_admin on lead_times for all using (can('admin.settings')) with check (can('admin.settings'));

-- Add-on names staff pick from. Switched off, not deleted, so old add-ons keep their name.
create table addon_options (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 200),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index addon_options_name_key on addon_options (lower(btrim(name)));
alter table addon_options enable row level security;
create policy addon_options_read on addon_options for select using (can('bookings.read'));
create policy addon_options_admin on addon_options for all using (can('admin.settings')) with check (can('admin.settings'));

-- Start the list from the add-on names already in use.
insert into addon_options (name)
select distinct on (lower(btrim(name))) btrim(name) from addons order by lower(btrim(name)), btrim(name)
on conflict do nothing;

-- Both tables change rarely and only by admins: every change goes to the audit log.
create function audit_settings() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_events (event_type, actor_id, detail)
  values ('settings_change', auth.uid(), jsonb_build_object('table', tg_table_name, 'action', lower(tg_op),
          'old', case when tg_op <> 'INSERT' then to_jsonb(old) end, 'new', case when tg_op <> 'DELETE' then to_jsonb(new) end));
  return null;
end $$;
revoke execute on function audit_settings() from public, anon, authenticated;
create trigger audit_lead_times after insert or update or delete on lead_times for each row execute function audit_settings();
create trigger audit_addon_options after insert or update or delete on addon_options for each row execute function audit_settings();

-- PAX count from Insightly. The traveller list stays the source for names; the app warns when the two differ.
alter table bookings add column pax_count int check (pax_count between 1 and 99);

-- Same lock-down as 0011 for the new tables.
revoke truncate, references, trigger on lead_times, addon_options from authenticated;
