-- An admin can allow a named non-company address (for example a Gmail account) to sign in. Everyone else is still refused:
-- the address must be added in Users first, and its permissions come only from the role the admin gave it.
alter table app_users add column external boolean not null default false;

alter table user_invites drop constraint user_invites_email_check;
alter table user_invites add constraint user_invites_email_check
  check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');

create or replace function enforce_company_domain() returns trigger
language plpgsql security definer set search_path = public as $$
declare e text := lower(coalesce(new.email, ''));
begin
  if e !~ '^[^@\s]+@rawtravel\.com$' and not exists (select 1 from user_invites where email = e)
     and not exists (select 1 from app_users where email = e and external) then
    raise exception 'Only rawtravel.com accounts, or addresses an admin has added, may sign in';
  end if;
  return new;
end $$;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv user_invites%rowtype;
begin
  select * into inv from user_invites where email = lower(new.email);
  insert into app_users (id, email, display_name, role, initials, external)
  values (new.id, lower(new.email),
          coalesce(inv.display_name, new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
          inv.role, inv.initials, lower(new.email) !~ '^[^@\s]+@rawtravel\.com$');
  delete from user_invites where email = lower(new.email);
  return new;
end $$;

create or replace function my_permissions() returns setof text
language sql stable security definer set search_path = public as $$
  select rp.permission
  from app_users u join role_permissions rp on rp.role = u.role
  where u.id = auth.uid() and u.active and (lower(u.email) like '%@rawtravel.com' or u.external)
$$;
