-- Admins can remove a user who has no records. Anyone who has created or owns bookings, issues, tasks, notes and so on
-- must be switched off instead, so the history keeps its owner.
create function delete_user(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare u app_users%rowtype;
begin
  if not can('admin.users') then raise exception 'Not allowed'; end if;
  if p_id = auth.uid() then raise exception 'You cannot delete your own account'; end if;
  select * into u from app_users where id = p_id;
  if not found then raise exception 'User not found'; end if;
  if u.role = 'admin' and u.active and not exists (select 1 from app_users where role = 'admin' and active and id <> p_id) then
    raise exception 'You cannot delete the last admin';
  end if;
  insert into audit_events (event_type, actor_id, detail)
  values ('user_delete', auth.uid(), jsonb_build_object('user', u.email, 'role', u.role));
  delete from auth.users where id = p_id;
exception when foreign_key_violation then
  raise exception 'HAS_RECORDS';
end $$;

revoke execute on function delete_user(uuid) from public, anon;
grant execute on function delete_user(uuid) to authenticated;
