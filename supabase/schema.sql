-- Hook Menclub — Supabase / Postgres schema
-- Run in the Supabase SQL editor (or `supabase db push`). Time zone: Asia/Bangkok.
-- Model: the STATION (chair) is the bookable resource. A barber is assigned to a station.

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ───────────── tables ─────────────
create table public.stations (
  id smallint primary key check (id between 1 and 4)
);
insert into public.stations (id) values (1), (2), (3), (4);

create table public.barbers (
  id smallint primary key,
  name text not null default '',            -- '' = UI shows placeholder "Barber N"
  station_id smallint unique references public.stations(id)  -- one barber per chair
);
insert into public.barbers (id, station_id) values (1,1),(2,2),(3,3),(4,4);

create table public.services (
  id text primary key,
  name_th text not null,
  name_en text not null,
  note_th text, note_en text,
  price integer not null check (price >= 0),
  price_plus boolean not null default false,       -- show "350++"
  duration_min integer not null check (duration_min > 0 and duration_min % 30 = 0),  -- PLACEHOLDERS until owner edits
  grp text not null default 'main' check (grp in ('main','perm')),
  sort smallint not null default 0,
  active boolean not null default true
);
insert into public.services (id,name_th,name_en,note_th,note_en,price,price_plus,duration_min,grp,sort) values
 ('cut','ตัดผมชาย','Men''s haircut',null,null,350,false,30,'main',1),
 ('cut-wash','ตัด + สระ','Haircut + wash',null,null,400,false,60,'main',2),
 ('cut-shave','ตัด + โกนหนวด','Haircut + shave',null,null,400,false,60,'main',3),
 ('cut-wash-shave','ตัด + สระ + โกนหนวด','Haircut + wash + shave',null,null,450,false,90,'main',4),
 ('kids-1-5','เด็กอายุ 1-5 ปี','Kids aged 1-5',null,null,250,false,30,'main',5),
 ('kids-6-12','เด็กอายุ 6-12 ปี','Kids aged 6-12',null,null,300,false,30,'main',6),
 ('wash-set','สระ + เซ็ท','Wash + set',null,null,200,false,30,'main',7),
 ('hair-tattoo','ตัด + แกะลาย','Haircut + hair tattoo','ขึ้นอยู่กับลาย','depends on design',350,true,60,'main',8),
 ('gray-dye','ตัด + ย้อมปิดผมขาว','Haircut + gray hair dye',null,null,700,false,90,'main',9),
 ('perm-curly','ดัดหยิก','Curly perm',null,null,1550,false,150,'perm',10),
 ('perm-volume','ดัดวอลลุ่ม','Volume perm',null,null,1550,false,150,'perm',11),
 ('perm-twist','ดัดฟอยล์','Twist foil',null,null,1550,false,150,'perm',12);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^0[689][0-9]{8}$' or phone ~ '^0[2-57][0-9]{7}$'),
  name text not null,
  visits integer not null default 0,
  no_show_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  service_id text not null references public.services(id),
  station_id smallint not null references public.stations(id),
  barber_id smallint references public.barbers(id),
  customer_id uuid references public.customers(id),
  customer_name text not null check (char_length(customer_name) between 1 and 80),
  phone text not null default '',
  note text not null default '' check (char_length(note) <= 200),
  booking_date date not null,                       -- Bangkok calendar date
  start_min smallint not null,                      -- minutes after midnight, Bangkok
  end_min smallint not null,
  starts_at timestamptz not null,                   -- same instant, used by reminders
  price integer not null,
  price_plus boolean not null default false,
  status text not null default 'confirmed' check (status in ('confirmed','arrived','done','no-show','cancelled')),
  source text not null default 'web' check (source in ('web','walk-in','phone','line')),
  reminder_24h_sent_at timestamptz,
  reminder_2h_sent_at timestamptz,
  created_at timestamptz not null default now(),

  -- opening hours 10:30–19:30, start on the 30-minute grid, ends before closing
  constraint within_hours check (start_min >= 630 and end_min <= 1170 and end_min > start_min and (start_min - 630) % 30 = 0),

  -- ★ DOUBLE BOOKING IS IMPOSSIBLE AT THE DATABASE LEVEL ★
  -- Same chair + same date + overlapping minute ranges, unless the earlier booking was cancelled.
  constraint no_double_booking exclude using gist (
    station_id with =,
    booking_date with =,
    int4range(start_min, end_min, '[)') with &&
  ) where (status <> 'cancelled')
);
create index bookings_date_idx on public.bookings (booking_date);

-- ───────────── staff allow-list ─────────────
create table public.staff (user_id uuid primary key references auth.users(id) on delete cascade);

create function public.is_staff() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;

-- keep customer counters in sync when staff change a booking status
create function public.sync_customer_counts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.customer_id is not null and new.status is distinct from old.status then
    update public.customers c set
      visits = (select count(*) from public.bookings b where b.customer_id = c.id and b.status = 'done'),
      no_show_count = (select count(*) from public.bookings b where b.customer_id = c.id and b.status = 'no-show')
    where c.id = new.customer_id;
  end if;
  return new;
end $$;
create trigger bookings_status_sync after update of status on public.bookings
  for each row execute function public.sync_customer_counts();

-- ───────────── Row Level Security ─────────────
alter table public.stations  enable row level security;
alter table public.barbers   enable row level security;
alter table public.services  enable row level security;
alter table public.customers enable row level security;
alter table public.bookings  enable row level security;
alter table public.staff     enable row level security;

-- Public may read shop config (no customer data)
create policy "public read stations" on public.stations for select to anon, authenticated using (true);
create policy "public read barbers"  on public.barbers  for select to anon, authenticated using (true);
create policy "public read services" on public.services for select to anon, authenticated using (active);
-- Only allow-listed staff may change config
create policy "staff write barbers"  on public.barbers  for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "staff write services" on public.services for all to authenticated using (public.is_staff()) with check (public.is_staff());
-- Customer data and bookings: staff only. The public has NO select/insert/update/delete policy at all.
create policy "staff all customers" on public.customers for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "staff all bookings"  on public.bookings  for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "staff read staff"    on public.staff     for select to authenticated using (user_id = auth.uid());

-- ───────────── controlled public functions ─────────────
-- What is busy on a date. Returns NO customer data, so it is safe for anon.
create function public.get_busy(p_date date)
returns table (station_id smallint, start_min smallint, end_min smallint)
language sql stable security definer set search_path = public as $$
  select station_id, start_min, end_min from public.bookings
  where booking_date = p_date and status <> 'cancelled'
$$;

-- The ONLY way for the public to create a booking.
-- p_station_id = null means "any available": the free chair with the fewest bookings that day.
create function public.create_booking(
  p_service_id text, p_date date, p_start_min smallint, p_station_id smallint,
  p_name text, p_phone text, p_note text default ''
) returns table (code text, station_id smallint, barber_id smallint, end_min smallint, price integer)
language plpgsql security definer set search_path = public as $$
declare
  v_svc public.services%rowtype;
  v_now timestamp := (now() at time zone 'Asia/Bangkok');
  v_station smallint;
  v_barber smallint;
  v_customer uuid;
  v_phone text := regexp_replace(coalesce(p_phone,''), '[\s\-]', '', 'g');
  v_code text;
  v_end smallint;
begin
  if char_length(trim(coalesce(p_name,''))) not between 1 and 80 then raise exception 'invalid_name'; end if;
  if v_phone ~ '^\+66' then v_phone := '0' || substr(v_phone, 4); end if;
  if not (v_phone ~ '^0[689][0-9]{8}$' or v_phone ~ '^0[2-57][0-9]{7}$') then raise exception 'invalid_phone'; end if;

  select * into v_svc from public.services where id = p_service_id and active;
  if not found then raise exception 'invalid_service'; end if;

  v_end := p_start_min + v_svc.duration_min;
  if p_start_min < 630 or v_end > 1170 or (p_start_min - 630) % 30 <> 0 then raise exception 'after_hours'; end if;
  if (p_date + make_interval(mins => p_start_min)) <= v_now then raise exception 'past'; end if;
  if p_date > (v_now::date + 14) then raise exception 'too_far'; end if;

  -- serialise bookings of the same day so "any available" is race-free (the exclusion constraint is the final guard)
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

  select id into v_barber from public.barbers where barbers.station_id = v_station;

  insert into public.customers (phone, name) values (v_phone, trim(p_name))
  on conflict (phone) do update set name = excluded.name
  returning id into v_customer;

  v_code := 'HK-' || upper(substr(translate(encode(gen_random_bytes(6), 'base64'), '+/=0O1IL', ''), 1, 5));

  begin
    insert into public.bookings (code, service_id, station_id, barber_id, customer_id, customer_name, phone, note,
      booking_date, start_min, end_min, starts_at, price, price_plus, source)
    values (v_code, v_svc.id, v_station, v_barber, v_customer, trim(p_name), v_phone, left(coalesce(p_note,''), 200),
      p_date, p_start_min, v_end, (p_date + make_interval(mins => p_start_min)) at time zone 'Asia/Bangkok',
      v_svc.price, v_svc.price_plus, 'web');
  exception when exclusion_violation then
    raise exception 'slot_taken';
  end;

  return query select v_code, v_station, v_barber, v_end, v_svc.price;
end $$;

revoke all on function public.create_booking(text,date,smallint,smallint,text,text,text) from public;
revoke all on function public.get_busy(date) from public;
grant execute on function public.create_booking(text,date,smallint,smallint,text,text,text) to anon, authenticated;
grant execute on function public.get_busy(date) to anon, authenticated;

-- Staff bookings (walk-in / phone / LINE): authenticated staff only. Allows past start times; phone optional.
-- Simplest approach: staff insert directly into public.bookings through the "staff all bookings" policy;
-- the exclusion constraint still prevents double booking.

-- ───────────── scheduled reminders (needs pg_cron + pg_net, see README) ─────────────
-- select cron.schedule('hook-reminders', '*/5 * * * *', $$
--   select net.http_post(url := 'https://<project>.supabase.co/functions/v1/send-reminders',
--                        headers := jsonb_build_object('Authorization','Bearer <service-role-or-cron-secret>'));
-- $$);
