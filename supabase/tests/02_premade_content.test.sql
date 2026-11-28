-- Phase 2 database tests: premade muscle groups, exercise library and splits.
-- The expected split contents below are a hand-written copy of SPEC 3.5,
-- kept independent of the seed migration (rest and week-4 sets are literal
-- values, not derived from a compound/isolation flag).
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Muscle groups
-- ---------------------------------------------------------------------------
select results_eq(
  $$select slug, name, sort_order from public.muscle_groups order by sort_order$$,
  $$values
    ('chest', 'Chest', 1), ('back', 'Back', 2), ('shoulders', 'Shoulders', 3),
    ('biceps', 'Biceps', 4), ('triceps', 'Triceps', 5), ('forearms', 'Forearms', 6),
    ('quads', 'Quads', 7), ('hamstrings', 'Hamstrings', 8), ('glutes', 'Glutes', 9),
    ('calves', 'Calves', 10), ('abs', 'Abs', 11)$$,
  'the 11 premade muscle groups, in order'
);

-- ---------------------------------------------------------------------------
-- Exercise library
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from public.exercises where user_id is null),
  90,
  '90 premade exercises'
);
select is_empty(
  $$select mg.slug from public.muscle_groups mg
    left join public.exercises e on e.muscle_group_id = mg.id and e.user_id is null
    group by mg.slug having count(e.id) < 6$$,
  'every muscle group has at least 6 premade exercises'
);
select is_empty(
  $$select name from public.exercises
    where user_id is null and (equipment is null or archived_at is not null or default_rest_seconds is not null)$$,
  'premade exercises have equipment, are not archived and use the default rest'
);
select results_eq(
  $$select name, tracking_type::text from public.exercises
    where user_id is null and tracking_type <> 'weight_reps' order by name$$,
  $$values
    ('45° Back Extension', 'bodyweight_reps'), ('Ab Wheel Rollout', 'bodyweight_reps'),
    ('Assisted Dip', 'assisted_reps'), ('Assisted Pull-up', 'assisted_reps'),
    ('Bench Dip', 'bodyweight_reps'), ('Chin-up', 'bodyweight_reps'),
    ('Crunch', 'bodyweight_reps'), ('Dead Hang', 'time'),
    ('Decline Sit-up', 'bodyweight_reps'), ('Dips', 'bodyweight_reps'),
    ('Glute-Ham Raise', 'bodyweight_reps'), ('Hanging Leg Raise', 'bodyweight_reps'),
    ('Nordic Curl', 'bodyweight_reps'), ('Plank', 'time'), ('Plate Pinch', 'time'),
    ('Pull-up', 'bodyweight_reps'), ('Push-up', 'bodyweight_reps'),
    ('Single-Leg Calf Raise', 'bodyweight_reps')$$,
  'non weight_reps tracking types'
);
select ok(
  exists (select 1 from public.exercises e join public.muscle_groups mg on mg.id = e.muscle_group_id
          where e.user_id is null and e.name = 'Conventional Deadlift' and mg.slug = 'hamstrings'),
  'Conventional Deadlift exists in the library as a swap option'
);
select ok(
  (select bool_and(e.id::text like '20000000-0000-0000-' || lpad(mg.sort_order::text, 4, '0') || '-%')
   from public.exercises e join public.muscle_groups mg on mg.id = e.muscle_group_id
   where e.user_id is null),
  'premade exercise UUIDs follow 20000000-0000-0000-00GG-... (GG = muscle group)'
);

-- ---------------------------------------------------------------------------
-- Splits
-- ---------------------------------------------------------------------------
select results_eq(
  $$select id::text, slug, name, default_weeks from public.split_templates
    where user_id is null order by slug$$,
  $$values
    ('30000000-0000-0000-0000-000000000003', 'full-body', 'Full Body', 8),
    ('30000000-0000-0000-0000-000000000001', 'ppl', 'Push/Pull/Legs', 8),
    ('30000000-0000-0000-0000-000000000002', 'upper-lower', 'Upper/Lower', 8)$$,
  'the 3 premade splits, 8 weeks each'
);

select set_eq(
  $$select t.slug, d.position, d.name, d.default_weekday::int
    from public.template_days d join public.split_templates t on t.id = d.template_id
    where t.user_id is null$$,
  $$values
    ('ppl', 0, 'Push A', 1), ('ppl', 1, 'Pull A', 2), ('ppl', 2, 'Legs A', 3),
    ('ppl', 3, 'Push B', 4), ('ppl', 4, 'Pull B', 5), ('ppl', 5, 'Legs B', 6),
    ('upper-lower', 0, 'Upper A', 1), ('upper-lower', 1, 'Lower A', 2),
    ('upper-lower', 2, 'Upper B', 4), ('upper-lower', 3, 'Lower B', 5),
    ('full-body', 0, 'Full Body A', 1), ('full-body', 1, 'Full Body B', 3),
    ('full-body', 2, 'Full Body C', 5)$$,
  'premade days, names and default weekdays (Mon-Sat / Mon,Tue,Thu,Fri / Mon,Wed,Fri)'
);

-- (slug, day, position, exercise, sets, rep_min, rep_max, rest, sets from week 4 or null)
create temp table expected (
  slug text, day int, pos int, exercise text, sets int, rep_min int, rep_max int,
  rest int, week4_sets int
);
insert into expected values
  -- Push A
  ('ppl', 0, 0, 'Barbell Bench Press',              4,  5,  8, 150, null),
  ('ppl', 0, 1, 'Overhead Press',                   3,  6, 10,  90, null),
  ('ppl', 0, 2, 'Incline Dumbbell Press',           3,  8, 12,  90, null),
  ('ppl', 0, 3, 'Cable Lateral Raise',              3, 12, 15,  75, 4),
  ('ppl', 0, 4, 'Triceps Pushdown',                 3, 10, 15,  75, 4),
  ('ppl', 0, 5, 'Overhead Cable Triceps Extension', 3, 10, 15,  75, 4),
  -- Pull A
  ('ppl', 1, 0, 'Barbell Row',                      4,  6, 10, 150, null),
  ('ppl', 1, 1, 'Lat Pulldown',                     3,  8, 12,  90, null),
  ('ppl', 1, 2, 'Seated Cable Row',                 3, 10, 12,  90, null),
  ('ppl', 1, 3, 'Face Pull',                        3, 12, 15,  75, 4),
  ('ppl', 1, 4, 'Barbell Curl',                     3,  8, 12,  75, 4),
  ('ppl', 1, 5, 'Hammer Curl',                      3, 10, 12,  75, 4),
  -- Legs A
  ('ppl', 2, 0, 'Back Squat',                       4,  5,  8, 150, null),
  ('ppl', 2, 1, 'Romanian Deadlift',                3,  8, 10,  90, null),
  ('ppl', 2, 2, 'Leg Press',                        3, 10, 12,  90, null),
  ('ppl', 2, 3, 'Lying Leg Curl',                   3, 10, 12,  75, 4),
  ('ppl', 2, 4, 'Standing Calf Raise',              4, 10, 15,  75, 5),
  ('ppl', 2, 5, 'Hanging Leg Raise',                3, 10, 15,  75, 4),
  -- Push B
  ('ppl', 3, 0, 'Incline Barbell Bench Press',      4,  6, 10, 150, null),
  ('ppl', 3, 1, 'Seated Dumbbell Shoulder Press',   3,  8, 12,  90, null),
  ('ppl', 3, 2, 'Cable Chest Fly',                  3, 12, 15,  75, 4),
  ('ppl', 3, 3, 'Dumbbell Lateral Raise',           4, 12, 20,  75, 5),
  ('ppl', 3, 4, 'Dips',                             3,  8, 12,  90, null),
  ('ppl', 3, 5, 'Skull Crusher',                    3, 10, 12,  75, 4),
  -- Pull B
  ('ppl', 4, 0, 'Pull-up',                          4,  6, 10, 150, null),
  ('ppl', 4, 1, 'One-Arm Dumbbell Row',             3,  8, 12,  90, null),
  ('ppl', 4, 2, 'Straight-Arm Pulldown',            3, 12, 15,  75, 4),
  ('ppl', 4, 3, 'Rear Delt Fly',                    3, 12, 15,  75, 4),
  ('ppl', 4, 4, 'Incline Dumbbell Curl',            3, 10, 12,  75, 4),
  ('ppl', 4, 5, 'Cable Curl',                       3, 12, 15,  75, 4),
  -- Legs B
  ('ppl', 5, 0, 'Bulgarian Split Squat',            3,  8, 12, 150, null),
  ('ppl', 5, 1, 'Stiff-Leg Deadlift',               3,  6, 10,  90, null),
  ('ppl', 5, 2, 'Hip Thrust',                       3,  8, 12,  90, null),
  ('ppl', 5, 3, '45° Back Extension',               3, 10, 15,  75, 4),
  ('ppl', 5, 4, 'Leg Extension',                    3, 12, 15,  75, 4),
  ('ppl', 5, 5, 'Seated Leg Curl',                  3, 10, 12,  75, 4),
  ('ppl', 5, 6, 'Seated Calf Raise',                4, 12, 15,  75, 5),
  -- Upper A
  ('upper-lower', 0, 0, 'Barbell Bench Press',              4,  5,  8, 150, null),
  ('upper-lower', 0, 1, 'Barbell Row',                      4,  6, 10,  90, null),
  ('upper-lower', 0, 2, 'Overhead Press',                   3,  6, 10,  90, null),
  ('upper-lower', 0, 3, 'Lat Pulldown',                     3,  8, 12,  90, null),
  ('upper-lower', 0, 4, 'Dumbbell Lateral Raise',           3, 12, 15,  75, 4),
  ('upper-lower', 0, 5, 'Barbell Curl',                     2, 10, 12,  75, 3),
  ('upper-lower', 0, 6, 'Triceps Pushdown',                 2, 10, 15,  75, 3),
  -- Lower A
  ('upper-lower', 1, 0, 'Back Squat',                       4,  5,  8, 150, null),
  ('upper-lower', 1, 1, 'Romanian Deadlift',                3,  8, 10,  90, null),
  ('upper-lower', 1, 2, 'Leg Press',                        3, 10, 12,  90, null),
  ('upper-lower', 1, 3, 'Lying Leg Curl',                   3, 10, 12,  75, 4),
  ('upper-lower', 1, 4, 'Standing Calf Raise',              4, 10, 15,  75, 5),
  ('upper-lower', 1, 5, 'Cable Crunch',                     3, 10, 15,  75, 4),
  -- Upper B
  ('upper-lower', 2, 0, 'Incline Dumbbell Press',           4,  8, 12, 150, null),
  ('upper-lower', 2, 1, 'Pull-up',                          4,  6, 10,  90, null),
  ('upper-lower', 2, 2, 'Seated Dumbbell Shoulder Press',   3,  8, 12,  90, null),
  ('upper-lower', 2, 3, 'Seated Cable Row',                 3, 10, 12,  90, null),
  ('upper-lower', 2, 4, 'Cable Chest Fly',                  3, 12, 15,  75, 4),
  ('upper-lower', 2, 5, 'Hammer Curl',                      3, 10, 12,  75, 4),
  ('upper-lower', 2, 6, 'Overhead Cable Triceps Extension', 3, 10, 12,  75, 4),
  -- Lower B
  ('upper-lower', 3, 0, 'Bulgarian Split Squat',            3,  8, 12, 150, null),
  ('upper-lower', 3, 1, 'Stiff-Leg Deadlift',               3,  6, 10,  90, null),
  ('upper-lower', 3, 2, 'Hip Thrust',                       3,  8, 12,  90, null),
  ('upper-lower', 3, 3, '45° Back Extension',               3, 10, 15,  75, 4),
  ('upper-lower', 3, 4, 'Leg Extension',                    3, 12, 15,  75, 4),
  ('upper-lower', 3, 5, 'Seated Leg Curl',                  3, 10, 12,  75, 4),
  ('upper-lower', 3, 6, 'Seated Calf Raise',                4, 12, 15,  75, 5),
  -- Full Body A
  ('full-body', 0, 0, 'Back Squat',                 3,  5,  8, 150, null),
  ('full-body', 0, 1, 'Barbell Bench Press',        3,  5,  8,  90, null),
  ('full-body', 0, 2, 'Barbell Row',                3,  6, 10,  90, null),
  ('full-body', 0, 3, 'Lying Leg Curl',             2, 10, 12,  75, 3),
  ('full-body', 0, 4, 'Dumbbell Lateral Raise',     2, 12, 15,  75, 3),
  ('full-body', 0, 5, 'Triceps Pushdown',           2, 10, 15,  75, 3),
  -- Full Body B
  ('full-body', 1, 0, 'Stiff-Leg Deadlift',         3,  6, 10, 150, null),
  ('full-body', 1, 1, 'Overhead Press',             3,  6, 10,  90, null),
  ('full-body', 1, 2, 'Lat Pulldown',               3,  8, 12,  90, null),
  ('full-body', 1, 3, 'Leg Press',                  3, 10, 12,  90, null),
  ('full-body', 1, 4, 'Barbell Curl',               2, 10, 12,  75, 3),
  ('full-body', 1, 5, 'Standing Calf Raise',        3, 10, 15,  75, 4),
  -- Full Body C
  ('full-body', 2, 0, 'Bulgarian Split Squat',      3,  8, 12, 150, null),
  ('full-body', 2, 1, 'Incline Dumbbell Press',     3,  8, 12,  90, null),
  ('full-body', 2, 2, 'Seated Cable Row',           3, 10, 12,  90, null),
  ('full-body', 2, 3, 'Romanian Deadlift',          3,  8, 10,  90, null),
  ('full-body', 2, 4, 'Face Pull',                  2, 12, 15,  75, 3),
  ('full-body', 2, 5, 'Cable Crunch',               2, 10, 15,  75, 3);

select set_eq(
  $$select t.slug, d.position as day, te.position as pos, e.name, te.sets, te.rep_min, te.rep_max,
           te.rest_seconds, te.set_progression
    from public.template_exercises te
    join public.template_days d on d.id = te.template_day_id
    join public.split_templates t on t.id = d.template_id
    join public.exercises e on e.id = te.exercise_id
    where t.user_id is null$$,
  $$select slug, day, pos, exercise, sets, rep_min, rep_max, rest,
           case when week4_sets is null then null
                else jsonb_build_array(
                  jsonb_build_object('from_week', 1, 'sets', sets),
                  jsonb_build_object('from_week', 4, 'sets', week4_sets))
           end
    from expected$$,
  'premade split exercises match SPEC 3.5 (sets, reps, rest, set progression)'
);

select is_empty(
  $$select te.id from public.template_exercises te
    join public.template_days d on d.id = te.template_day_id
    join public.split_templates t on t.id = d.template_id
    join public.exercises e on e.id = te.exercise_id
    where t.user_id is null and e.user_id is not null$$,
  'premade splits only use premade exercises'
);
select is_empty(
  $$select 1 from public.template_exercises te
    join public.template_days d on d.id = te.template_day_id
    join public.split_templates t on t.id = d.template_id
    join public.exercises e on e.id = te.exercise_id
    where t.user_id is null and e.name = 'Conventional Deadlift'$$,
  'no conventional deadlift in any premade split'
);

-- ---------------------------------------------------------------------------
-- As an authenticated user: read everything, change nothing
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test');

create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is((select count(*)::int from public.muscle_groups), 11, 'user reads all muscle groups');
select is((select count(*)::int from public.exercises), 90, 'user reads all premade exercises');
select is((select count(*)::int from public.split_templates), 3, 'user reads all premade splits');
select is((select count(*)::int from public.template_days), 13, 'user reads all premade days');
select is((select count(*)::int from public.template_exercises), 82, 'user reads all premade template exercises');

select is_empty(
  $$update public.exercises set name = 'Hacked' where user_id is null returning id$$,
  'user cannot update premade exercises'
);
select is_empty(
  $$delete from public.exercises where user_id is null returning id$$,
  'user cannot delete premade exercises'
);
select throws_ok(
  $$update public.muscle_groups set name = 'Hacked'$$,
  '42501', null, 'user cannot update muscle groups'
);
select is_empty(
  $$update public.split_templates set name = 'Hacked' where user_id is null returning id$$,
  'user cannot update premade splits'
);
select is_empty(
  $$delete from public.template_exercises returning id$$,
  'user cannot delete premade template exercises'
);
select throws_ok(
  $$insert into public.template_days (template_id, position, name)
    values ('30000000-0000-0000-0000-000000000001', 9, 'Extra')$$,
  '42501', null, 'user cannot add days to a premade split'
);

-- start_program works on every seeded split and copies all its exercises
insert into ids values ('ppl', public.start_program('30000000-0000-0000-0000-000000000001', 'fixed_weekdays', 8, '2026-12-07'));
select is(
  (select count(*)::int from public.program_exercises pe join public.program_days d on d.id = pe.program_day_id
   where d.program_id = (select v from ids where k = 'ppl')),
  37, 'start_program(ppl) copies 37 exercises'
);
select is(
  (select array_agg(weekday order by position) from public.program_days where program_id = (select v from ids where k = 'ppl')),
  array[1, 2, 3, 4, 5, 6]::smallint[], 'ppl program uses Mon-Sat'
);

-- start_program completes the previous active program by itself.
insert into ids values ('ul', public.start_program('30000000-0000-0000-0000-000000000002', 'fixed_weekdays', 8, '2026-12-07'));
select is(
  (select count(*)::int from public.program_exercises pe join public.program_days d on d.id = pe.program_day_id
   where d.program_id = (select v from ids where k = 'ul')),
  27, 'start_program(upper-lower) copies 27 exercises'
);
select is(
  (select array_agg(weekday order by position) from public.program_days where program_id = (select v from ids where k = 'ul')),
  array[1, 2, 4, 5]::smallint[], 'upper-lower program uses Mon, Tue, Thu, Fri'
);

insert into ids values ('fb', public.start_program('30000000-0000-0000-0000-000000000003', 'fixed_weekdays', 8, '2026-12-07'));
select is(
  (select count(*)::int from public.program_exercises pe join public.program_days d on d.id = pe.program_day_id
   where d.program_id = (select v from ids where k = 'fb')),
  18, 'start_program(full-body) copies 18 exercises'
);
select is(
  (select array_agg(weekday order by position) from public.program_days where program_id = (select v from ids where k = 'fb')),
  array[1, 3, 5]::smallint[], 'full-body program uses Mon, Wed, Fri'
);
select is(
  (select count(*)::int from public.programs where status = 'active'),
  1, 'only the last started program is active'
);

select * from finish();
rollback;
