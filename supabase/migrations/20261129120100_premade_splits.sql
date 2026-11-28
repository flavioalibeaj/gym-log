-- Phase 2: premade splits (SPEC 3.5): Push/Pull/Legs, Upper/Lower, Full Body.
--
-- Templates have fixed UUIDs (30000000-0000-0000-0000-00000000000N) and slugs.
-- Days are addressed by (template slug, position), exercises by
-- (template slug, day position, position), so later migrations can update them.
-- Weekdays: 0 = Sunday ... 6 = Saturday.
--
-- Defaults (SPEC 3.5 guidelines), derived from the 'c' (compound) / 'i'
-- (isolation) flag below:
--   rest: 150s for the first exercise of each day, 90s compounds, 75s isolation
--   set progression: isolation gets +1 set from week 4; compounds stay the same
-- Classification decided with the owner: Hip Thrust and Dips are compounds,
-- 45° Back Extension is isolation.

insert into public.split_templates (id, user_id, slug, name, description, default_weeks) values
  ('30000000-0000-0000-0000-000000000001', null, 'ppl', 'Push/Pull/Legs',
   'Six days a week: two rounds of push, pull and legs. High volume for each muscle twice a week.', 8),
  ('30000000-0000-0000-0000-000000000002', null, 'upper-lower', 'Upper/Lower',
   'Four days a week alternating upper and lower body. Each muscle trained twice a week.', 8),
  ('30000000-0000-0000-0000-000000000003', null, 'full-body', 'Full Body',
   'Three full-body sessions a week. A good fit for a busy schedule.', 8);

insert into public.template_days (template_id, position, name, default_weekday)
select t.id, v.position, v.name, v.weekday
from (values
  ('ppl',         0, 'Push A',       1),
  ('ppl',         1, 'Pull A',       2),
  ('ppl',         2, 'Legs A',       3),
  ('ppl',         3, 'Push B',       4),
  ('ppl',         4, 'Pull B',       5),
  ('ppl',         5, 'Legs B',       6),
  ('upper-lower', 0, 'Upper A',      1),
  ('upper-lower', 1, 'Lower A',      2),
  ('upper-lower', 2, 'Upper B',      4),
  ('upper-lower', 3, 'Lower B',      5),
  ('full-body',   0, 'Full Body A',  1),
  ('full-body',   1, 'Full Body B',  3),
  ('full-body',   2, 'Full Body C',  5)
) as v (template_slug, position, name, weekday)
join public.split_templates t on t.slug = v.template_slug and t.user_id is null;

insert into public.template_exercises (
  template_day_id, exercise_id, position, sets, rep_min, rep_max, rest_seconds, set_progression
)
select
  d.id,
  e.id,
  v.position,
  v.sets,
  v.rep_min,
  v.rep_max,
  case
    when v.position = 0 then 150
    when v.kind = 'c' then 90
    else 75
  end,
  case
    when v.kind = 'i' then jsonb_build_array(
      jsonb_build_object('from_week', 1, 'sets', v.sets),
      jsonb_build_object('from_week', 4, 'sets', v.sets + 1)
    )
  end
from (values
  -- Push/Pull/Legs ---------------------------------------------------------
  -- Push A
  ('ppl', 0, 0, 'Barbell Bench Press',              4,  5,  8, 'c'),
  ('ppl', 0, 1, 'Overhead Press',                   3,  6, 10, 'c'),
  ('ppl', 0, 2, 'Incline Dumbbell Press',           3,  8, 12, 'c'),
  ('ppl', 0, 3, 'Cable Lateral Raise',              3, 12, 15, 'i'),
  ('ppl', 0, 4, 'Triceps Pushdown',                 3, 10, 15, 'i'),
  ('ppl', 0, 5, 'Overhead Cable Triceps Extension', 3, 10, 15, 'i'),
  -- Pull A
  ('ppl', 1, 0, 'Barbell Row',                      4,  6, 10, 'c'),
  ('ppl', 1, 1, 'Lat Pulldown',                     3,  8, 12, 'c'),
  ('ppl', 1, 2, 'Seated Cable Row',                 3, 10, 12, 'c'),
  ('ppl', 1, 3, 'Face Pull',                        3, 12, 15, 'i'),
  ('ppl', 1, 4, 'Barbell Curl',                     3,  8, 12, 'i'),
  ('ppl', 1, 5, 'Hammer Curl',                      3, 10, 12, 'i'),
  -- Legs A
  ('ppl', 2, 0, 'Back Squat',                       4,  5,  8, 'c'),
  ('ppl', 2, 1, 'Romanian Deadlift',                3,  8, 10, 'c'),
  ('ppl', 2, 2, 'Leg Press',                        3, 10, 12, 'c'),
  ('ppl', 2, 3, 'Lying Leg Curl',                   3, 10, 12, 'i'),
  ('ppl', 2, 4, 'Standing Calf Raise',              4, 10, 15, 'i'),
  ('ppl', 2, 5, 'Hanging Leg Raise',                3, 10, 15, 'i'),
  -- Push B
  ('ppl', 3, 0, 'Incline Barbell Bench Press',      4,  6, 10, 'c'),
  ('ppl', 3, 1, 'Seated Dumbbell Shoulder Press',   3,  8, 12, 'c'),
  ('ppl', 3, 2, 'Cable Chest Fly',                  3, 12, 15, 'i'),
  ('ppl', 3, 3, 'Dumbbell Lateral Raise',           4, 12, 20, 'i'),
  ('ppl', 3, 4, 'Dips',                             3,  8, 12, 'c'),
  ('ppl', 3, 5, 'Skull Crusher',                    3, 10, 12, 'i'),
  -- Pull B
  ('ppl', 4, 0, 'Pull-up',                          4,  6, 10, 'c'),
  ('ppl', 4, 1, 'One-Arm Dumbbell Row',             3,  8, 12, 'c'),
  ('ppl', 4, 2, 'Straight-Arm Pulldown',            3, 12, 15, 'i'),
  ('ppl', 4, 3, 'Rear Delt Fly',                    3, 12, 15, 'i'),
  ('ppl', 4, 4, 'Incline Dumbbell Curl',            3, 10, 12, 'i'),
  ('ppl', 4, 5, 'Cable Curl',                       3, 12, 15, 'i'),
  -- Legs B
  ('ppl', 5, 0, 'Bulgarian Split Squat',            3,  8, 12, 'c'),
  ('ppl', 5, 1, 'Stiff-Leg Deadlift',               3,  6, 10, 'c'),
  ('ppl', 5, 2, 'Hip Thrust',                       3,  8, 12, 'c'),
  ('ppl', 5, 3, '45° Back Extension',               3, 10, 15, 'i'),
  ('ppl', 5, 4, 'Leg Extension',                    3, 12, 15, 'i'),
  ('ppl', 5, 5, 'Seated Leg Curl',                  3, 10, 12, 'i'),
  ('ppl', 5, 6, 'Seated Calf Raise',                4, 12, 15, 'i'),

  -- Upper/Lower ------------------------------------------------------------
  -- Upper A
  ('upper-lower', 0, 0, 'Barbell Bench Press',              4,  5,  8, 'c'),
  ('upper-lower', 0, 1, 'Barbell Row',                      4,  6, 10, 'c'),
  ('upper-lower', 0, 2, 'Overhead Press',                   3,  6, 10, 'c'),
  ('upper-lower', 0, 3, 'Lat Pulldown',                     3,  8, 12, 'c'),
  ('upper-lower', 0, 4, 'Dumbbell Lateral Raise',           3, 12, 15, 'i'),
  ('upper-lower', 0, 5, 'Barbell Curl',                     2, 10, 12, 'i'),
  ('upper-lower', 0, 6, 'Triceps Pushdown',                 2, 10, 15, 'i'),
  -- Lower A
  ('upper-lower', 1, 0, 'Back Squat',                       4,  5,  8, 'c'),
  ('upper-lower', 1, 1, 'Romanian Deadlift',                3,  8, 10, 'c'),
  ('upper-lower', 1, 2, 'Leg Press',                        3, 10, 12, 'c'),
  ('upper-lower', 1, 3, 'Lying Leg Curl',                   3, 10, 12, 'i'),
  ('upper-lower', 1, 4, 'Standing Calf Raise',              4, 10, 15, 'i'),
  ('upper-lower', 1, 5, 'Cable Crunch',                     3, 10, 15, 'i'),
  -- Upper B
  ('upper-lower', 2, 0, 'Incline Dumbbell Press',           4,  8, 12, 'c'),
  ('upper-lower', 2, 1, 'Pull-up',                          4,  6, 10, 'c'),
  ('upper-lower', 2, 2, 'Seated Dumbbell Shoulder Press',   3,  8, 12, 'c'),
  ('upper-lower', 2, 3, 'Seated Cable Row',                 3, 10, 12, 'c'),
  ('upper-lower', 2, 4, 'Cable Chest Fly',                  3, 12, 15, 'i'),
  ('upper-lower', 2, 5, 'Hammer Curl',                      3, 10, 12, 'i'),
  ('upper-lower', 2, 6, 'Overhead Cable Triceps Extension', 3, 10, 12, 'i'),
  -- Lower B
  ('upper-lower', 3, 0, 'Bulgarian Split Squat',            3,  8, 12, 'c'),
  ('upper-lower', 3, 1, 'Stiff-Leg Deadlift',               3,  6, 10, 'c'),
  ('upper-lower', 3, 2, 'Hip Thrust',                       3,  8, 12, 'c'),
  ('upper-lower', 3, 3, '45° Back Extension',               3, 10, 15, 'i'),
  ('upper-lower', 3, 4, 'Leg Extension',                    3, 12, 15, 'i'),
  ('upper-lower', 3, 5, 'Seated Leg Curl',                  3, 10, 12, 'i'),
  ('upper-lower', 3, 6, 'Seated Calf Raise',                4, 12, 15, 'i'),

  -- Full Body --------------------------------------------------------------
  -- Full Body A
  ('full-body', 0, 0, 'Back Squat',                 3,  5,  8, 'c'),
  ('full-body', 0, 1, 'Barbell Bench Press',        3,  5,  8, 'c'),
  ('full-body', 0, 2, 'Barbell Row',                3,  6, 10, 'c'),
  ('full-body', 0, 3, 'Lying Leg Curl',             2, 10, 12, 'i'),
  ('full-body', 0, 4, 'Dumbbell Lateral Raise',     2, 12, 15, 'i'),
  ('full-body', 0, 5, 'Triceps Pushdown',           2, 10, 15, 'i'),
  -- Full Body B
  ('full-body', 1, 0, 'Stiff-Leg Deadlift',         3,  6, 10, 'c'),
  ('full-body', 1, 1, 'Overhead Press',             3,  6, 10, 'c'),
  ('full-body', 1, 2, 'Lat Pulldown',               3,  8, 12, 'c'),
  ('full-body', 1, 3, 'Leg Press',                  3, 10, 12, 'c'),
  ('full-body', 1, 4, 'Barbell Curl',               2, 10, 12, 'i'),
  ('full-body', 1, 5, 'Standing Calf Raise',        3, 10, 15, 'i'),
  -- Full Body C
  ('full-body', 2, 0, 'Bulgarian Split Squat',      3,  8, 12, 'c'),
  ('full-body', 2, 1, 'Incline Dumbbell Press',     3,  8, 12, 'c'),
  ('full-body', 2, 2, 'Seated Cable Row',           3, 10, 12, 'c'),
  ('full-body', 2, 3, 'Romanian Deadlift',          3,  8, 10, 'c'),
  ('full-body', 2, 4, 'Face Pull',                  2, 12, 15, 'i'),
  ('full-body', 2, 5, 'Cable Crunch',               2, 10, 15, 'i')
) as v (template_slug, day_position, position, exercise_name, sets, rep_min, rep_max, kind)
join public.split_templates t on t.slug = v.template_slug and t.user_id is null
join public.template_days d on d.template_id = t.id and d.position = v.day_position
-- Left join so a misspelled exercise name fails the NOT NULL on exercise_id
-- instead of silently dropping the row.
left join public.exercises e on e.name = v.exercise_name and e.user_id is null;

do $$
begin
  if (select count(*)
      from public.template_exercises te
      join public.template_days d on d.id = te.template_day_id
      join public.split_templates t on t.id = d.template_id
      where t.user_id is null and t.slug in ('ppl', 'upper-lower', 'full-body')) <> 82 then
    raise exception 'premade split seed: expected 82 template exercises (37 + 27 + 18)';
  end if;
end;
$$;
