create table public.pflab_athletes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  profile_path text not null,
  profile_key_hash text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint pflab_athletes_profile_path_format check (profile_path ~ '^atleta-[A-Za-z0-9_-]+\\.html$')
);
create index pflab_athletes_owner_name_idx on public.pflab_athletes(owner_id, display_name);
create table public.pflab_publications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  athlete_id uuid not null references public.pflab_athletes(id) on delete restrict,
  sport text not null default 'Muay Thai' check (sport = 'Muay Thai'),
  category text not null default 'Equipo general',
  week_start date not null,
  day_index smallint not null check (day_index between 0 and 6),
  day_date date not null,
  routine jsonb not null check (jsonb_typeof(routine) = 'object'),
  published_at timestamptz not null default now()
);
create index pflab_publications_athlete_history_idx on public.pflab_publications(athlete_id, published_at desc);
alter table public.pflab_athletes enable row level security;
alter table public.pflab_publications enable row level security;
create policy pflab_athletes_select_own on public.pflab_athletes for select to authenticated using ((select auth.uid()) = owner_id);
create policy pflab_athletes_insert_own on public.pflab_athletes for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy pflab_athletes_update_own on public.pflab_athletes for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy pflab_publications_select_own on public.pflab_publications for select to authenticated using ((select auth.uid()) = owner_id);
create policy pflab_publications_insert_own on public.pflab_publications for insert to authenticated with check (
  (select auth.uid()) = owner_id and exists (
    select 1 from public.pflab_athletes a
    where a.id = athlete_id and a.owner_id = (select auth.uid()) and a.is_active
  )
);
grant select, insert, update on public.pflab_athletes to authenticated;
grant select, insert on public.pflab_publications to authenticated;
