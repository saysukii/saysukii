-- what each person has done with each notice on their bell: popped up as a toast, read, or
-- cleared. kept here, not in one browser, so a notice cleared on the laptop is cleared on the phone.
-- it only adds a place to keep that; nothing already here changes.
create table if not exists public.notice_states (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  notice_id text not null,
  toasted_at timestamptz,
  read_at timestamptz,
  cleared_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (profile_id, notice_id)
);

create index if not exists notice_states_recent_idx
  on public.notice_states (profile_id, updated_at desc);

-- each person reads and writes only their own
alter table public.notice_states enable row level security;
drop policy if exists notice_states_own on public.notice_states;
create policy notice_states_own on public.notice_states
  for all to authenticated using (profile_id = auth.uid()) with check (profile_id = auth.uid());
grant select, insert, update on public.notice_states to authenticated;
grant all on public.notice_states to service_role;
