-- Security review: the signed-out role needs nothing in this database (every page requires sign-in), and signed-in users only
-- need what row-level security then filters. TRUNCATE, REFERENCES and TRIGGER are never needed by the API roles.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;

-- Trigger helpers must not be callable as API functions.
revoke execute on function audit_bulletin(), audit_complaint_delete(), set_complaint_destination() from public, anon, authenticated;
