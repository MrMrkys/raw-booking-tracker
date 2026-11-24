-- The Manila team is now called CS (customer service).
alter type app_role rename value 'manila' to 'cs';
alter type note_category rename value 'manila' to 'cs';
alter type log_kind rename value 'manila' to 'cs';
alter table bookings rename column manila_followup to cs_followup;
update change_history set field = 'cs_followup' where field = 'manila_followup';
update auth.users set email = 'cs-demo@rawtravel.com' where email = 'manila-demo@rawtravel.com';
update app_users set email = 'cs-demo@rawtravel.com', display_name = 'CS Demo' where email = 'manila-demo@rawtravel.com';
