alter table public.pflab_athletes
  add column central_player_id text,
  add column training_maxes jsonb not null default '{}'::jsonb,
  add column training_maxes_synced_at timestamptz;

alter table public.pflab_athletes
  add constraint pflab_athletes_training_maxes_object
  check (jsonb_typeof(training_maxes) = 'object');
