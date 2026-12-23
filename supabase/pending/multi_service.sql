-- ============================================================================
-- PENDING / NOT APPLIED.  Multi-service bookings (several menu items in one visit).
--
-- This file lives in supabase/pending/ on purpose: `supabase db push` only reads supabase/migrations/.
-- Review it, then copy it to supabase/migrations/<timestamp>_multi_service.sql and apply it to a SCRATCH
-- project first. After it is applied, flip `capabilities.multiService` to true in
-- src/services/data/supabaseRepo.ts and make createBooking call `create_booking_multi` (see the end of this file).
--
-- Design: public.bookings keeps ONE row per visit (so the no_double_booking exclusion constraint, reminders
-- and emails keep working). service_id stays the primary (first) service, price/end_min become the totals, and
-- the full list is stored in public.booking_services.
-- ============================================================================

-- 1. Which services a menu item includes. Two services sharing a component overlap and may not be booked together.
--    (Mirror of COMPONENTS in src/shared/lib/selection.ts. Confirm the rules with the owner.)
create table public.service_components (
  service_id text not null references public.services(id) on delete cascade,
  component  text not null,
  primary key (service_id, component)
);

insert into public.service_components (service_id, component) values
  ('cut','cut'),
  ('cut-wash','cut'), ('cut-wash','wash'),
  ('cut-shave','cut'), ('cut-shave','shave'),
  ('cut-wash-shave','cut'), ('cut-wash-shave','wash'), ('cut-wash-shave','shave'),
  ('kids-1-5','cut'), ('kids-6-12','cut'),
  ('wash-set','wash'), ('wash-set','set'),
  ('hair-tattoo','cut'), ('hair-tattoo','tattoo'),
  ('gray-dye','cut'), ('gray-dye','dye'),
  ('perm-curly','perm'), ('perm-curly','cut'), ('perm-curly','wash'),
  ('perm-volume','perm'), ('perm-volume','cut'), ('perm-volume','wash'),
  ('perm-twist','perm'), ('perm-twist','cut'), ('perm-twist','wash');

-- 2. The services of each booking, with the price/duration at booking time.
create table public.booking_services (
  booking_id   uuid not null references public.bookings(id) on delete cascade,
  service_id   text not null references public.services(id),
  price        integer  not null,
  price_plus   boolean  not null default false,
  duration_min smallint not null,
  position     smallint not null,
  primary key (booking_id, service_id)
);

alter table public.service_components enable row level security;
alter table public.booking_services   enable row level security;
create policy "everyone reads components" on public.service_components for select using (true);
create policy "staff all booking_services" on public.booking_services for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "own booking_services" on public.booking_services for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id and b.user_id = auth.uid()));

-- 3. create_booking_multi: same checks as create_booking, for 1..n services.
create function public.create_booking_multi(
  p_service_ids text[], p_date date, p_start_min smallint, p_station_id smallint, p_note text default ''
) returns table (id uuid, code text, station_id smallint, barber_id smallint, end_min smallint, price integer, price_plus boolean)
language plpgsql security definer set search_path = public as $$
declare
  v_cust public.customers%rowtype;
  v_now timestamp := (now() at time zone 'Asia/Bangkok');
  v_n int := coalesce(array_length(p_service_ids, 1), 0);
  v_found int;
  v_duration int;
  v_price int;
  v_plus boolean;
  v_station smallint;
  v_barber smallint;
  v_code text;
  v_end smallint;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into v_cust from public.customers where user_id = auth.uid();
  if not found or v_cust.email = '' then raise exception 'profile_incomplete'; end if;

  if v_n < 1 or v_n > 6 or (select count(distinct x) from unnest(p_service_ids) x) <> v_n then raise exception 'invalid_service'; end if;
  select count(*), sum(duration_min), sum(price), bool_or(price_plus) into v_found, v_duration, v_price, v_plus
    from public.services s where s.id = any (p_service_ids) and s.active;
  if v_found <> v_n then raise exception 'invalid_service'; end if;

  -- no two chosen services may include the same component (never charge twice for a haircut)
  if exists (
    select 1 from public.service_components a join public.service_components b
      on a.component = b.component and a.service_id < b.service_id
    where a.service_id = any (p_service_ids) and b.service_id = any (p_service_ids)
  ) then raise exception 'invalid_service'; end if;

  v_end := p_start_min + v_duration;
  if p_start_min < 630 or v_end > 1170 or (p_start_min - 630) % 30 <> 0 then raise exception 'after_hours'; end if;
  if (p_date + make_interval(mins => p_start_min)) <= v_now then raise exception 'past'; end if;
  if p_date > (v_now::date + 14) then raise exception 'too_far'; end if;

  perform pg_advisory_xact_lock(hashtext('hook-booking-' || p_date::text));

  if p_station_id is null then
    select s.id into v_station from public.stations s
    where not exists (select 1 from public.bookings b
                      where b.station_id = s.id and b.booking_date = p_date and b.status <> 'cancelled'
                        and int4range(b.start_min, b.end_min) && int4range(p_start_min, v_end))
    order by (select count(*) from public.bookings b
              where b.station_id = s.id and b.booking_date = p_date and b.status <> 'cancelled'), s.id
    limit 1;
    if v_station is null then raise exception 'slot_taken'; end if;
  else
    v_station := p_station_id;
  end if;

  select bb.id into v_barber from public.barbers bb where bb.station_id = v_station;
  v_code := 'HK-' || upper(substr(translate(encode(extensions.gen_random_bytes(6), 'base64'), '+/=0O1IL', ''), 1, 5));

  begin
    insert into public.bookings (code, service_id, station_id, barber_id, customer_id, user_id, email, customer_name, phone, note,
      booking_date, start_min, end_min, starts_at, price, price_plus, source)
    values (v_code, p_service_ids[1], v_station, v_barber, v_cust.id, auth.uid(), v_cust.email, v_cust.name, v_cust.phone, left(coalesce(p_note,''), 200),
      p_date, p_start_min, v_end, (p_date + make_interval(mins => p_start_min)) at time zone 'Asia/Bangkok',
      v_price, v_plus, 'web')
    returning bookings.id into v_id;
  exception when exclusion_violation then
    raise exception 'slot_taken';
  end;

  insert into public.booking_services (booking_id, service_id, price, price_plus, duration_min, position)
  select v_id, s.id, s.price, s.price_plus, s.duration_min, array_position(p_service_ids, s.id)
  from public.services s where s.id = any (p_service_ids);

  return query select v_id, v_code, v_station, v_barber, v_end, v_price, v_plus;
end $$;

revoke all on function public.create_booking_multi(text[],date,smallint,smallint,text) from public, anon;
grant execute on function public.create_booking_multi(text[],date,smallint,smallint,text) to authenticated;

-- ---------------------------------------------------------------------------
-- App changes to make once this is applied (not done yet, on purpose):
--   * supabaseRepo.createBooking: call rpc('create_booking_multi', { p_service_ids: input.serviceIds ?? [input.serviceId], ... })
--     and return serviceIds on the Booking; rowToBooking / my_bookings should read booking_services to fill serviceIds.
--   * capabilities.multiService: true
--   * emails (supabase/functions/booking-email, send-reminders) show booking.service_id only: join booking_services.
-- ---------------------------------------------------------------------------
