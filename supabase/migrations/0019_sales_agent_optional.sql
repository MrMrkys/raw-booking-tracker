-- A booking can have no sales agent (owner, 28 Nov 2026): when Insightly has no User Responsible, the sales agent stays
-- blank instead of falling back to the record owner or the first admin.
alter table bookings alter column sales_agent_id drop not null;
