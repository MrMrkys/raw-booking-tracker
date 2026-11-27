-- Import is removed from the app (owner decision 27 Nov 2026, OQ8): bookings arrive from Insightly or are entered by hand.
-- The import_batches table and bookings.import_batch_id stay, so the 236 imported bookings keep their origin.
delete from role_permissions where permission = 'admin.import';
