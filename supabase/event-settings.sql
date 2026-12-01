begin;

create table if not exists public.cm_trophy_event_settings (
  event text primary key,
  registration_open boolean not null default true
);

-- Backfill the previous global deadline only when the column is first added.
alter table public.cm_trophy_event_settings
  add column if not exists registration_deadline timestamptz default '2026-12-10 23:59:00+05:30';
alter table public.cm_trophy_event_settings
  alter column registration_deadline drop default;

alter table public.cm_trophy_event_settings enable row level security;
revoke all on public.cm_trophy_event_settings from public, anon, authenticated;
grant select on public.cm_trophy_event_settings to service_role;

insert into public.cm_trophy_event_settings (event, registration_deadline)
select event, '2026-12-10 23:59:00+05:30'::timestamptz from (values
  ('marathon'),
  ('cricket'),
  ('football-men'),
  ('football-women'),
  ('volleyball'),
  ('badminton'),
  ('carrom'),
  ('group-dance'),
  ('fugdi'),
  ('ghumat-aarti-men'),
  ('ghumat-aarti-women'),
  ('street-play'),
  ('solo-singing'),
  ('rangoli'),
  ('painting'),
  ('street-play-state'),
  ('volleyball-women'),
  ('cricket-women'),
  ('yogasana'),
  ('short-film'),
  ('reel-making')
) as initial(event)
on conflict (event) do nothing;

do $$
begin
  if to_regclass('public.cm_trophy_registrations') is not null then
    drop trigger if exists cm_trophy_check_event_open on public.cm_trophy_registrations;
  end if;
end $$;
drop function if exists public.cm_trophy_check_event_open();

commit;
