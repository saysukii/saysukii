-- three more letters to the team about a production. each only adds a place to keep something;
-- nothing already here changes.

-- 24 hours before each shift, the person on it is reminded. this keeps when the shift was when they
-- were ("2026-12-07 19:00"), so it goes once, and again only if the shift moves.
alter table public.production_shifts add column if not exists reminded_for text;

-- the event's details (venue, studio address, dress code, production days) as they were last shared,
-- so sharing updates can tell the crew only what changed.
alter table public.productions add column if not exists sent_details jsonb;

-- someone taken off a production after they'd been told they were on it. they hear on the next
-- share, then the row goes. put back on before then, and it's as if nothing happened.
create table if not exists public.production_departures (
  inquiry_id uuid not null references public.productions(inquiry_id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  removed_at timestamptz not null default now(),
  -- the shifts they'd been sent, so their note can say which days are off
  shifts jsonb,
  primary key (inquiry_id, profile_id)
);

alter table public.production_departures enable row level security;
drop policy if exists production_departures_admin_all on public.production_departures;
create policy production_departures_admin_all on public.production_departures
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.production_departures to authenticated;
grant all on public.production_departures to service_role;
