-- Tighten function privileges (Supabase security advisor). Trigger functions never need to be callable
-- through the API; only signed-in users need can(), my_permissions() and log_event().
alter function touch_row() set search_path = public;

revoke execute on function
  audit_user_change(), create_checklist(), enforce_company_domain(), handle_new_user(), log_changes(), touch_row()
  from public, anon, authenticated;

revoke execute on function can(text), my_permissions(), log_event(text, jsonb) from public, anon;
grant execute on function can(text), my_permissions(), log_event(text, jsonb) to authenticated;
