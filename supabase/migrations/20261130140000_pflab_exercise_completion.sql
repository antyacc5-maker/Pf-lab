create table if not exists public.pflab_exercise_completions (
  athlete_id uuid not null references public.pflab_athletes(id) on delete cascade,
  publication_id uuid not null references public.pflab_publications(id) on delete cascade,
  block text not null check (block in ('preventive','warm','main')),
  exercise_index smallint not null check (exercise_index >= 0 and exercise_index < 60),
  completed boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (athlete_id, publication_id, block, exercise_index)
);
alter table public.pflab_exercise_completions enable row level security;
revoke all on public.pflab_exercise_completions from anon, authenticated;
grant all on public.pflab_exercise_completions to service_role;
