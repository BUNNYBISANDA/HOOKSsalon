-- This project does not auto-grant table privileges to the API roles, so grant them explicitly.
-- Row Level Security (policies in the first migration) still decides which rows each role can see or change.

-- The public site (signed out) may read the shop config only.
grant select on public.stations, public.barbers, public.services to anon;

-- Signed-in users: RLS limits them.
--   customers: read own row (staff: everything)    bookings / staff / barber_contacts: staff only
--   barbers / services: owner writes
grant select on public.stations, public.barbers, public.services to authenticated;
grant select, insert, update, delete on public.customers, public.bookings, public.barber_contacts to authenticated;
grant select on public.staff to authenticated;
grant insert, update, delete on public.barbers, public.services to authenticated;
