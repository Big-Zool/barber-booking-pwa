-- AM BARBER schema: tables, row-level security, booking functions, realtime.
-- Studio time zone for every calendar rule: Asia/Famagusta.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('client', 'owner');
create type public.booking_mode as enum ('studio', 'home');
create type public.booking_status as enum ('booked', 'done', 'cancelled', 'noshow');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null check (length(btrim(full_name)) > 0 and length(full_name) <= 120),
  -- a reachable number: at least six digits (this also rejects sign-ups that skip the phone)
  phone       text not null check (length(phone) <= 40 and length(regexp_replace(phone, '\D', '', 'g')) >= 6),
  role        public.user_role not null default 'client',
  created_at  timestamptz not null default now()
);

create table public.services (
  id            uuid primary key default gen_random_uuid(),
  name_en       text not null check (length(btrim(name_en)) > 0),
  name_ar       text not null default '',
  name_tr       text not null default '',
  name_ru       text not null default '',
  desc_en       text not null default '',
  desc_ar       text not null default '',
  desc_tr       text not null default '',
  desc_ru       text not null default '',
  price         integer not null check (price >= 0),
  duration_min  integer not null check (duration_min between 5 and 600),
  home_ok       boolean not null default true,
  active        boolean not null default true,
  sort          integer not null default 0
);

create table public.hours (
  weekday     smallint primary key check (weekday between 0 and 6), -- 0 = Sunday
  is_open     boolean not null default true,
  open_time   time not null default '08:00',
  close_time  time not null default '21:00',
  -- closed days may keep any times; only open days must make sense
  check (not is_open or close_time > open_time)
);

-- single row: id is always true
create table public.settings (
  id               boolean primary key default true check (id),
  home_enabled     boolean not null default true,
  travel_fee       integer not null default 200 check (travel_fee >= 0),
  home_buffer_min  integer not null default 30 check (home_buffer_min between 0 and 240),
  slot_step_min    integer not null default 15 check (slot_step_min between 5 and 120),
  days_ahead       integer not null default 30 check (days_ahead between 1 and 365),
  loyalty_target   integer not null default 5 check (loyalty_target between 1 and 50),
  barber_name      text not null default '',
  bio              text not null default '',
  studio_address   text not null default '',
  city             text not null default '',
  instagram        text not null default '',
  phone            text not null default ''
);

create table public.bookings (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null references public.profiles (id) on delete cascade,
  service_id   uuid references public.services (id) on delete set null,
  mode         public.booking_mode not null,
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  -- end of the blocked range: ends_at plus the travel buffer for home visits
  block_end    timestamptz not null,
  address      text check (length(address) <= 500),
  note         text check (length(note) <= 500),
  price        integer not null check (price >= 0),
  travel_fee   integer not null default 0 check (travel_fee >= 0),
  reward_used  boolean not null default false,
  -- stamps this booking spent (the loyalty target at the time); 0 for paid visits
  reward_cost  integer not null default 0 check (reward_cost >= 0),
  status       public.booking_status not null default 'booked',
  created_at   timestamptz not null default now(),
  check (ends_at > starts_at and block_end >= ends_at),
  -- two bookings that hold time can never overlap, whatever the race
  constraint bookings_no_overlap
    exclude using gist (tstzrange(starts_at, block_end, '[)') with &&)
    where (status <> 'cancelled')
);

create index bookings_customer_idx on public.bookings (customer_id, starts_at);
create index bookings_starts_idx on public.bookings (starts_at);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'owner');
$$;

-- Loyalty without an access check; only called from other definer functions.
create or replace function public._loyalty(p_user uuid)
returns table (stamps integer, target integer, available boolean)
language sql
stable
security definer
set search_path = public
as $$
  -- a ledger, not a watermark: stamps earned by paid done visits minus stamps spent by
  -- rewards that were not cancelled. Surplus rolls over; cancelling any reward refunds it.
  with l as (
    select
      count(*) filter (where b.status = 'done' and not b.reward_used)::integer as earned,
      coalesce(sum(b.reward_cost) filter (where b.reward_used and b.status <> 'cancelled'), 0)::integer as spent
    from public.bookings b
    where b.customer_id = p_user
  )
  select least(greatest(l.earned - l.spent, 0), s.loyalty_target),
         s.loyalty_target,
         greatest(l.earned - l.spent, 0) >= s.loyalty_target
  from l, public.settings s;
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.services enable row level security;
alter table public.hours    enable row level security;
alter table public.settings enable row level security;
alter table public.bookings enable row level security;

-- public catalogue: anyone can read, only the owner writes
-- visitors see the live menu; signed-in users also see hidden services named in their own history
create policy "services readable"  on public.services for select to anon using (active);
create policy "services signed in" on public.services for select to authenticated using (
  active
  or public.is_owner()
  or exists (select 1 from public.bookings b where b.customer_id = auth.uid() and b.service_id = services.id)
);
create policy "services owner"     on public.services for all    to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "hours readable"     on public.hours    for select to anon, authenticated using (true);
create policy "hours owner"        on public.hours    for all    to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "settings readable"  on public.settings for select to anon, authenticated using (true);
create policy "settings owner"     on public.settings for all    to authenticated using (public.is_owner()) with check (public.is_owner());

-- profiles: a client reads and edits only their own row; the owner reads and writes all
create policy "profiles self read"   on public.profiles for select to authenticated using (id = auth.uid() or public.is_owner());
create policy "profiles self update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles owner"       on public.profiles for all    to authenticated using (public.is_owner()) with check (public.is_owner());

-- clients may only change their name and phone, never their role
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- bookings: read own (owner reads all); nobody writes directly, only through functions
create policy "bookings read" on public.bookings for select to authenticated using (customer_id = auth.uid() or public.is_owner());
revoke insert, update, delete on public.bookings from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Taken ranges for a studio-time day, with no client details.
-- Only days inside the booking window are answered, so history cannot be scraped.
-- The upper bound reaches past midnight by the travel buffer, so a late home visit
-- sees early bookings of the next day.
create or replace function public.get_busy(day date)
returns table (start_at timestamptz, end_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select b.starts_at, b.block_end
  from public.bookings b, public.settings s
  where b.status <> 'cancelled'
    and day between (now() at time zone 'Asia/Famagusta')::date
                and (now() at time zone 'Asia/Famagusta')::date + (greatest(s.days_ahead, 1) - 1)
    and b.starts_at < (((day + 1)::timestamp at time zone 'Asia/Famagusta') + make_interval(mins => s.home_buffer_min))
    and b.block_end > (day::timestamp at time zone 'Asia/Famagusta')
  order by b.starts_at;
$$;

create or replace function public.book(
  p_service_id uuid,
  p_mode public.booking_mode,
  p_starts_at timestamptz,
  p_address text,
  p_note text,
  p_use_reward boolean
)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_svc       public.services;
  v_set       public.settings;
  v_h         public.hours;
  v_day       date := (p_starts_at at time zone 'Asia/Famagusta')::date;
  v_today     date := (now() at time zone 'Asia/Famagusta')::date;
  v_open      timestamptz;
  v_close     timestamptz;
  v_end       timestamptz;
  v_block     timestamptz;
  v_reward_ok boolean;
  v_row       public.bookings;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;

  select * into v_set from public.settings limit 1;
  select * into v_svc from public.services where id = p_service_id;
  if not found or not v_svc.active then raise exception 'service_unavailable'; end if;

  if p_mode = 'home' then
    if not v_set.home_enabled then raise exception 'home_disabled'; end if;
    if not v_svc.home_ok then raise exception 'service_unavailable'; end if;
    if coalesce(btrim(p_address), '') = '' then raise exception 'address_required'; end if;
  end if;
  if length(coalesce(p_address, '')) > 500 or length(coalesce(p_note, '')) > 500 then
    raise exception 'invalid_input';
  end if;

  if p_starts_at < now() + interval '30 minutes' then raise exception 'in_past'; end if;
  if v_day < v_today or v_day > v_today + (greatest(v_set.days_ahead, 1) - 1) then
    raise exception 'outside_window';
  end if;

  select * into v_h from public.hours where weekday = extract(dow from v_day)::smallint;
  if not found or not v_h.is_open then raise exception 'outside_hours'; end if;

  -- real instants, so daylight-saving days are judged by elapsed time, not wall-clock sums
  v_open  := (v_day + v_h.open_time)  at time zone 'Asia/Famagusta';
  v_close := (v_day + v_h.close_time) at time zone 'Asia/Famagusta';
  v_end   := p_starts_at + make_interval(mins => v_svc.duration_min);
  v_block := v_end + make_interval(mins => case when p_mode = 'home' then v_set.home_buffer_min else 0 end);

  if p_starts_at < v_open or v_end > v_close then raise exception 'outside_hours'; end if;
  -- whole minutes on the slot grid only: no 10:07 bookings that fragment the day
  if date_trunc('minute', p_starts_at) <> p_starts_at
     or (extract(epoch from (p_starts_at - v_open))::bigint / 60) % v_set.slot_step_min <> 0 then
    raise exception 'outside_hours';
  end if;

  -- one booking at a time; the exclusion constraint is the last line of defence
  perform pg_advisory_xact_lock(hashtext('amb.book'));

  if exists (
    select 1 from public.bookings
    where status <> 'cancelled'
      and tstzrange(starts_at, block_end, '[)') && tstzrange(p_starts_at, v_block, '[)')
  ) then
    raise exception 'slot_taken';
  end if;

  -- one account cannot hold the whole calendar
  if not public.is_owner() and (
    select count(*) from public.bookings
    where customer_id = v_uid and status = 'booked' and starts_at > now()
  ) >= 3 then
    raise exception 'too_many_bookings';
  end if;

  if p_use_reward then
    select available into v_reward_ok from public._loyalty(v_uid);
    if not coalesce(v_reward_ok, false) then raise exception 'no_reward'; end if;
  end if;

  insert into public.bookings (customer_id, service_id, mode, starts_at, ends_at, block_end, address, note, price, travel_fee, reward_used, reward_cost)
  values (
    v_uid, v_svc.id, p_mode, p_starts_at, v_end, v_block,
    case when p_mode = 'home' then btrim(p_address) end,
    nullif(btrim(coalesce(p_note, '')), ''),
    case when p_use_reward then 0 else v_svc.price end,
    case when p_mode = 'home' then v_set.travel_fee else 0 end,
    coalesce(p_use_reward, false),
    case when p_use_reward then v_set.loyalty_target else 0 end
  )
  returning * into v_row;
  return v_row;
exception
  when exclusion_violation then raise exception 'slot_taken';
end;
$$;

create or replace function public.cancel_booking(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.bookings;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into v_b from public.bookings where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if v_b.status <> 'booked' then raise exception 'not_allowed'; end if;
  if not public.is_owner() then
    if v_b.customer_id <> auth.uid() or v_b.starts_at <= now() then raise exception 'not_allowed'; end if;
  end if;
  update public.bookings set status = 'cancelled' where id = p_id;
end;
$$;

create or replace function public.set_booking_status(p_id uuid, p_status public.booking_status)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  update public.bookings set status = p_status where id = p_id;
  if not found then raise exception 'not_found'; end if;
exception
  when exclusion_violation then raise exception 'slot_taken';
end;
$$;

create or replace function public.loyalty_for(p_user uuid)
returns table (stamps integer, target integer, available boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_user is null then raise exception 'not_allowed'; end if;
  if p_user is distinct from auth.uid() and not public.is_owner() then raise exception 'not_allowed'; end if;
  return query select * from public._loyalty(p_user);
end;
$$;

create or replace function public.customers_overview()
returns table (id uuid, full_name text, phone text, created_at timestamptz, visits integer, stamps integer, reward_available boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  return query
    select p.id, p.full_name, p.phone, p.created_at,
           (select count(*)::integer from public.bookings b where b.customer_id = p.id and b.status = 'done'),
           l.stamps, l.available
    from public.profiles p
    cross join lateral public._loyalty(p.id) l
    where p.role = 'client'
    order by p.full_name;
end;
$$;

create or replace function public.reorder_services(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'not_allowed'; end if;
  update public.services s set sort = x.ord
  from unnest(p_ids) with ordinality as x(id, ord)
  where s.id = x.id;
end;
$$;

-- Fallback: any auth user without a profile gets one from their sign-up metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    -- no fallback: a sign-up without a real phone fails the profiles check and is rolled back
    coalesce(btrim(new.raw_user_meta_data ->> 'phone'), ''),
    'client'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Durable sign-up throttle, shared by every edge-function instance.
create table public.signup_attempts (
  key  text not null,
  at   timestamptz not null default now()
);
create index signup_attempts_key_idx on public.signup_attempts (key, at);
alter table public.signup_attempts enable row level security; -- no policies: service role only
revoke all on public.signup_attempts from anon, authenticated;

-- Records one attempt and returns the seconds to wait (0 = allowed).
create or replace function public.signup_rate_check(p_key text, p_max integer, p_window_sec integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
  v_oldest timestamptz;
begin
  -- one caller at a time per key, so the count and the insert are a single decision.
  -- Two-argument form: class 7701 is the sign-up namespace, so these keys can never collide
  -- with the booking lock. A stuck lock gives up after two seconds instead of piling up.
  set local lock_timeout = '2s';
  begin
    perform pg_advisory_xact_lock(7701, hashtext(p_key));
  exception when lock_not_available then
    -- too busy to decide: refuse politely with a short wait rather than erroring or letting it through
    return 5;
  end;
  delete from public.signup_attempts where at < now() - interval '1 day';
  select count(*), min(at) into v_count, v_oldest
  from public.signup_attempts
  where key = p_key and at > now() - make_interval(secs => p_window_sec);
  if v_count >= p_max then
    return greatest(1, ceil(extract(epoch from (v_oldest + make_interval(secs => p_window_sec) - now())))::integer);
  end if;
  insert into public.signup_attempts (key) values (p_key);
  return 0;
end;
$$;
revoke execute on function public.signup_rate_check(text, integer, integer) from public, anon, authenticated;
grant execute on function public.signup_rate_check(text, integer, integer) to service_role;

-- Same answer without recording an attempt (used to look at the site-wide count first).
create or replace function public.signup_rate_peek(p_key text, p_max integer, p_window_sec integer)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case when count(*) >= p_max
    then greatest(1, ceil(extract(epoch from (min(at) + make_interval(secs => p_window_sec) - now())))::integer)
    else 0 end
  from public.signup_attempts
  where key = p_key and at > now() - make_interval(secs => p_window_sec);
$$;
revoke execute on function public.signup_rate_peek(text, integer, integer) from public, anon, authenticated;
grant execute on function public.signup_rate_peek(text, integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Function access
-- ---------------------------------------------------------------------------
revoke execute on function public._loyalty(uuid) from public, anon, authenticated;
revoke execute on function public.is_owner() from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.book(uuid, public.booking_mode, timestamptz, text, text, boolean) from public, anon;
revoke execute on function public.cancel_booking(uuid) from public, anon;
revoke execute on function public.set_booking_status(uuid, public.booking_status) from public, anon;
revoke execute on function public.loyalty_for(uuid) from public, anon;
revoke execute on function public.customers_overview() from public, anon;
revoke execute on function public.reorder_services(uuid[]) from public, anon;

grant execute on function public.get_busy(date) to anon, authenticated;
grant execute on function public.is_owner() to authenticated;
grant execute on function public.book(uuid, public.booking_mode, timestamptz, text, text, boolean) to authenticated;
grant execute on function public.cancel_booking(uuid) to authenticated;
grant execute on function public.set_booking_status(uuid, public.booking_status) to authenticated;
grant execute on function public.loyalty_for(uuid) to authenticated;
grant execute on function public.customers_overview() to authenticated;
grant execute on function public.reorder_services(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime for the owner's agenda (row-level security still applies)
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.bookings;
