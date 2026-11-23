-- Link from a booking to its Insightly record. The trip code is shown as a hyperlink to this address.
-- Only https addresses on insightly.com are accepted, so the link can never be a script or another site.
alter table bookings
  add column insightly_url text
  check (insightly_url is null or insightly_url ~* '^https://([a-z0-9-]+\.)*insightly\.com/[^\s]*$');
