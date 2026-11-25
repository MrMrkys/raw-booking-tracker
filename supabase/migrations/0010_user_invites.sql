-- Admins can add a person before their first sign-in. The role, name and initials are applied when they first sign in with Google.
create table user_invites (
  email text primary key check (email = lower(email) and email ~ '^[^@\s]+@rawtravel\.com$'),
  display_name text not null,
  role app_role not null,
  initials text,
  invited_by uuid references app_users(id),
  created_at timestamptz not null default now()
);
alter table user_invites enable row level security;
create policy user_invites_admin on user_invites for all using (can('admin.users')) with check (can('admin.users'));
revoke all on user_invites from anon;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv user_invites%rowtype;
begin
  select * into inv from user_invites where email = lower(new.email);
  insert into app_users (id, email, display_name, role, initials)
  values (new.id, lower(new.email),
          coalesce(inv.display_name, new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
          inv.role, inv.initials);
  delete from user_invites where email = lower(new.email);
  return new;
end $$;
