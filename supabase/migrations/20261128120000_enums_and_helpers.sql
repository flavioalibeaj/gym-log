-- Phase 0: enums and shared helper functions.
--
-- Helpers live in the `private` schema, which is NOT exposed through the Data API,
-- so they never show up as RPC endpoints or in the generated types.

create schema if not exists private;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enums (generated TS types become string unions)
-- ---------------------------------------------------------------------------
create type public.weight_unit as enum ('kg', 'lb');
create type public.timer_alert as enum ('sound', 'vibration', 'both');
create type public.app_theme as enum ('light', 'dark', 'system');
create type public.tracking_type as enum (
  'weight_reps',
  'bodyweight_reps',
  'assisted_reps',
  'time',
  'distance_time'
);
create type public.program_status as enum ('active', 'saved', 'completed');
create type public.schedule_mode as enum ('fixed_weekdays', 'sequence');
create type public.workout_status as enum ('in_progress', 'completed', 'discarded');
create type public.workout_exercise_status as enum ('done', 'skipped');
create type public.set_type as enum ('warmup', 'working', 'drop');

-- ---------------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- set_progression validator (used by check constraints)
--
-- Valid: null, or a non-empty array of {"from_week": int >= 1, "sets": int 1..20}
-- with strictly increasing from_week and no other keys.
-- e.g. [{"from_week":1,"sets":3},{"from_week":4,"sets":4}]
-- ---------------------------------------------------------------------------
create or replace function private.is_valid_set_progression(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  e jsonb;
  w numeric;
  s numeric;
  prev_week numeric := 0;
begin
  if p is null then
    return true;
  end if;

  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) = 0 then
    return false;
  end if;

  for e in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(e) <> 'object' then
      return false;
    end if;
    if (select count(*) from jsonb_object_keys(e)) <> 2 then
      return false;
    end if;
    if coalesce(jsonb_typeof(e -> 'from_week'), '') <> 'number'
       or coalesce(jsonb_typeof(e -> 'sets'), '') <> 'number' then
      return false;
    end if;

    w := (e ->> 'from_week')::numeric;
    s := (e ->> 'sets')::numeric;

    if w <> trunc(w) or s <> trunc(s) or w < 1 or s < 1 or s > 20 or w <= prev_week then
      return false;
    end if;

    prev_week := w;
  end loop;

  return true;
end;
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
