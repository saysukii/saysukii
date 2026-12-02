-- what each person was last sent of a production's schedule, so their next update can show what
-- changed: the old shift crossed out, the new beside it. it only adds a place to keep that; nothing
-- already here changes, and it stays empty for each person until the next time they're shared.
alter table public.production_people add column if not exists sent_schedule jsonb;
