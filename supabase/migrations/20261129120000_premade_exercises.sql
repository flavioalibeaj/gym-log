-- Phase 2: premade muscle groups and exercise library (SPEC 3.4, 3.5).
--
-- Fixed UUIDs so later migrations can update rows safely:
--   muscle groups  10000000-0000-0000-0000-0000000000NN   (NN = sort order)
--   exercises      20000000-0000-0000-00GG-0000000000NN   (GG = muscle group number)
-- Premade rows have user_id null (readable by every authenticated user,
-- writable by nobody through the API).

-- ---------------------------------------------------------------------------
-- Muscle groups (fixed list)
-- ---------------------------------------------------------------------------
insert into public.muscle_groups (id, slug, name, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'chest',      'Chest',       1),
  ('10000000-0000-0000-0000-000000000002', 'back',       'Back',        2),
  ('10000000-0000-0000-0000-000000000003', 'shoulders',  'Shoulders',   3),
  ('10000000-0000-0000-0000-000000000004', 'biceps',     'Biceps',      4),
  ('10000000-0000-0000-0000-000000000005', 'triceps',    'Triceps',     5),
  ('10000000-0000-0000-0000-000000000006', 'forearms',   'Forearms',    6),
  ('10000000-0000-0000-0000-000000000007', 'quads',      'Quads',       7),
  ('10000000-0000-0000-0000-000000000008', 'hamstrings', 'Hamstrings',  8),
  ('10000000-0000-0000-0000-000000000009', 'glutes',     'Glutes',      9),
  ('10000000-0000-0000-0000-000000000010', 'calves',     'Calves',     10),
  ('10000000-0000-0000-0000-000000000011', 'abs',        'Abs',        11);

-- ---------------------------------------------------------------------------
-- Premade exercises
-- Equipment vocabulary: barbell, dumbbell, cable, machine, bodyweight,
-- smith_machine, ez_bar, plate.
-- ---------------------------------------------------------------------------
insert into public.exercises (id, user_id, name, muscle_group_id, equipment, tracking_type)
select v.id::uuid, null, v.name, mg.id, v.equipment, v.tracking_type::public.tracking_type
from (values
  -- Chest
  ('20000000-0000-0000-0001-000000000001', 'Barbell Bench Press',                 'chest',      'barbell',       'weight_reps'),
  ('20000000-0000-0000-0001-000000000002', 'Incline Barbell Bench Press',         'chest',      'barbell',       'weight_reps'),
  ('20000000-0000-0000-0001-000000000003', 'Incline Dumbbell Press',              'chest',      'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0001-000000000004', 'Cable Chest Fly',                     'chest',      'cable',         'weight_reps'),
  ('20000000-0000-0000-0001-000000000005', 'Dumbbell Bench Press',                'chest',      'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0001-000000000006', 'Machine Chest Press',                 'chest',      'machine',       'weight_reps'),
  ('20000000-0000-0000-0001-000000000007', 'Decline Bench Press',                 'chest',      'barbell',       'weight_reps'),
  ('20000000-0000-0000-0001-000000000008', 'Pec Deck',                            'chest',      'machine',       'weight_reps'),
  ('20000000-0000-0000-0001-000000000009', 'Push-up',                             'chest',      'bodyweight',    'bodyweight_reps'),
  -- Back
  ('20000000-0000-0000-0002-000000000001', 'Barbell Row',                         'back',       'barbell',       'weight_reps'),
  ('20000000-0000-0000-0002-000000000002', 'Lat Pulldown',                        'back',       'cable',         'weight_reps'),
  ('20000000-0000-0000-0002-000000000003', 'Seated Cable Row',                    'back',       'cable',         'weight_reps'),
  ('20000000-0000-0000-0002-000000000004', 'Pull-up',                             'back',       'bodyweight',    'bodyweight_reps'),
  ('20000000-0000-0000-0002-000000000005', 'One-Arm Dumbbell Row',                'back',       'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0002-000000000006', 'Straight-Arm Pulldown',               'back',       'cable',         'weight_reps'),
  ('20000000-0000-0000-0002-000000000007', 'Chest-Supported Row',                 'back',       'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0002-000000000008', 'T-Bar Row',                           'back',       'barbell',       'weight_reps'),
  ('20000000-0000-0000-0002-000000000009', 'Machine Row',                         'back',       'machine',       'weight_reps'),
  ('20000000-0000-0000-0002-000000000010', 'Chin-up',                             'back',       'bodyweight',    'bodyweight_reps'),
  ('20000000-0000-0000-0002-000000000011', 'Assisted Pull-up',                    'back',       'machine',       'assisted_reps'),
  -- Shoulders
  ('20000000-0000-0000-0003-000000000001', 'Overhead Press',                      'shoulders',  'barbell',       'weight_reps'),
  ('20000000-0000-0000-0003-000000000002', 'Seated Dumbbell Shoulder Press',      'shoulders',  'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0003-000000000003', 'Cable Lateral Raise',                 'shoulders',  'cable',         'weight_reps'),
  ('20000000-0000-0000-0003-000000000004', 'Dumbbell Lateral Raise',              'shoulders',  'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0003-000000000005', 'Face Pull',                           'shoulders',  'cable',         'weight_reps'),
  ('20000000-0000-0000-0003-000000000006', 'Rear Delt Fly',                       'shoulders',  'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0003-000000000007', 'Machine Shoulder Press',              'shoulders',  'machine',       'weight_reps'),
  ('20000000-0000-0000-0003-000000000008', 'Arnold Press',                        'shoulders',  'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0003-000000000009', 'Reverse Pec Deck',                    'shoulders',  'machine',       'weight_reps'),
  ('20000000-0000-0000-0003-000000000010', 'Upright Row',                         'shoulders',  'barbell',       'weight_reps'),
  -- Biceps
  ('20000000-0000-0000-0004-000000000001', 'Barbell Curl',                        'biceps',     'barbell',       'weight_reps'),
  ('20000000-0000-0000-0004-000000000002', 'Hammer Curl',                         'biceps',     'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0004-000000000003', 'Incline Dumbbell Curl',               'biceps',     'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0004-000000000004', 'Cable Curl',                          'biceps',     'cable',         'weight_reps'),
  ('20000000-0000-0000-0004-000000000005', 'Dumbbell Curl',                       'biceps',     'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0004-000000000006', 'EZ-Bar Curl',                         'biceps',     'ez_bar',        'weight_reps'),
  ('20000000-0000-0000-0004-000000000007', 'Preacher Curl',                       'biceps',     'ez_bar',        'weight_reps'),
  ('20000000-0000-0000-0004-000000000008', 'Concentration Curl',                  'biceps',     'dumbbell',      'weight_reps'),
  -- Triceps
  ('20000000-0000-0000-0005-000000000001', 'Triceps Pushdown',                    'triceps',    'cable',         'weight_reps'),
  ('20000000-0000-0000-0005-000000000002', 'Overhead Cable Triceps Extension',    'triceps',    'cable',         'weight_reps'),
  ('20000000-0000-0000-0005-000000000003', 'Dips',                                'triceps',    'bodyweight',    'bodyweight_reps'),
  ('20000000-0000-0000-0005-000000000004', 'Skull Crusher',                       'triceps',    'ez_bar',        'weight_reps'),
  ('20000000-0000-0000-0005-000000000005', 'Close-Grip Bench Press',              'triceps',    'barbell',       'weight_reps'),
  ('20000000-0000-0000-0005-000000000006', 'Overhead Dumbbell Triceps Extension', 'triceps',    'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0005-000000000007', 'Bench Dip',                           'triceps',    'bodyweight',    'bodyweight_reps'),
  ('20000000-0000-0000-0005-000000000008', 'Assisted Dip',                        'triceps',    'machine',       'assisted_reps'),
  -- Forearms
  ('20000000-0000-0000-0006-000000000001', 'Wrist Curl',                          'forearms',   'barbell',       'weight_reps'),
  ('20000000-0000-0000-0006-000000000002', 'Reverse Wrist Curl',                  'forearms',   'barbell',       'weight_reps'),
  ('20000000-0000-0000-0006-000000000003', 'Reverse Curl',                        'forearms',   'ez_bar',        'weight_reps'),
  ('20000000-0000-0000-0006-000000000004', 'Behind-the-Back Wrist Curl',          'forearms',   'barbell',       'weight_reps'),
  ('20000000-0000-0000-0006-000000000005', 'Dead Hang',                           'forearms',   'bodyweight',    'time'),
  ('20000000-0000-0000-0006-000000000006', 'Plate Pinch',                         'forearms',   'plate',         'time'),
  -- Quads
  ('20000000-0000-0000-0007-000000000001', 'Back Squat',                          'quads',      'barbell',       'weight_reps'),
  ('20000000-0000-0000-0007-000000000002', 'Leg Press',                           'quads',      'machine',       'weight_reps'),
  ('20000000-0000-0000-0007-000000000003', 'Bulgarian Split Squat',               'quads',      'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0007-000000000004', 'Leg Extension',                       'quads',      'machine',       'weight_reps'),
  ('20000000-0000-0000-0007-000000000005', 'Hack Squat',                          'quads',      'machine',       'weight_reps'),
  ('20000000-0000-0000-0007-000000000006', 'Front Squat',                         'quads',      'barbell',       'weight_reps'),
  ('20000000-0000-0000-0007-000000000007', 'Goblet Squat',                        'quads',      'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0007-000000000008', 'Walking Lunge',                       'quads',      'dumbbell',      'weight_reps'),
  ('20000000-0000-0000-0007-000000000009', 'Smith Machine Squat',                 'quads',      'smith_machine', 'weight_reps'),
  -- Hamstrings (and erectors)
  ('20000000-0000-0000-0008-000000000001', 'Romanian Deadlift',                   'hamstrings', 'barbell',       'weight_reps'),
  ('20000000-0000-0000-0008-000000000002', 'Stiff-Leg Deadlift',                  'hamstrings', 'barbell',       'weight_reps'),
  ('20000000-0000-0000-0008-000000000003', 'Lying Leg Curl',                      'hamstrings', 'machine',       'weight_reps'),
  ('20000000-0000-0000-0008-000000000004', 'Seated Leg Curl',                     'hamstrings', 'machine',       'weight_reps'),
  ('20000000-0000-0000-0008-000000000005', '45° Back Extension',                  'hamstrings', 'bodyweight',    'bodyweight_reps'),
  ('20000000-0000-0000-0008-000000000006', 'Conventional Deadlift',               'hamstrings', 'barbell',       'weight_reps'),
  ('20000000-0000-0000-0008-000000000007', 'Good Morning',                        'hamstrings', 'barbell',       'weight_reps'),
  ('20000000-0000-0000-0008-000000000008', 'Nordic Curl',                         'hamstrings', 'bodyweight',    'bodyweight_reps'),
  ('20000000-0000-0000-0008-000000000009', 'Glute-Ham Raise',                     'hamstrings', 'bodyweight',    'bodyweight_reps'),
  ('20000000-0000-0000-0008-000000000010', 'Single-Leg RDL',                      'hamstrings', 'dumbbell',      'weight_reps'),
  -- Glutes
  ('20000000-0000-0000-0009-000000000001', 'Hip Thrust',                          'glutes',     'barbell',       'weight_reps'),
  ('20000000-0000-0000-0009-000000000002', 'Glute Bridge',                        'glutes',     'barbell',       'weight_reps'),
  ('20000000-0000-0000-0009-000000000003', 'Cable Pull-Through',                  'glutes',     'cable',         'weight_reps'),
  ('20000000-0000-0000-0009-000000000004', 'Cable Kickback',                      'glutes',     'cable',         'weight_reps'),
  ('20000000-0000-0000-0009-000000000005', 'Hip Abduction Machine',               'glutes',     'machine',       'weight_reps'),
  ('20000000-0000-0000-0009-000000000006', 'Step-up',                             'glutes',     'dumbbell',      'weight_reps'),
  -- Calves
  ('20000000-0000-0000-0010-000000000001', 'Standing Calf Raise',                 'calves',     'machine',       'weight_reps'),
  ('20000000-0000-0000-0010-000000000002', 'Seated Calf Raise',                   'calves',     'machine',       'weight_reps'),
  ('20000000-0000-0000-0010-000000000003', 'Leg Press Calf Raise',                'calves',     'machine',       'weight_reps'),
  ('20000000-0000-0000-0010-000000000004', 'Smith Machine Calf Raise',            'calves',     'smith_machine', 'weight_reps'),
  ('20000000-0000-0000-0010-000000000005', 'Single-Leg Calf Raise',               'calves',     'bodyweight',    'bodyweight_reps'),
  ('20000000-0000-0000-0010-000000000006', 'Donkey Calf Raise',                   'calves',     'machine',       'weight_reps'),
  -- Abs
  ('20000000-0000-0000-0011-000000000001', 'Hanging Leg Raise',                   'abs',        'bodyweight',    'bodyweight_reps'),
  ('20000000-0000-0000-0011-000000000002', 'Cable Crunch',                        'abs',        'cable',         'weight_reps'),
  ('20000000-0000-0000-0011-000000000003', 'Plank',                               'abs',        'bodyweight',    'time'),
  ('20000000-0000-0000-0011-000000000004', 'Ab Wheel Rollout',                    'abs',        'bodyweight',    'bodyweight_reps'),
  ('20000000-0000-0000-0011-000000000005', 'Crunch',                              'abs',        'bodyweight',    'bodyweight_reps'),
  ('20000000-0000-0000-0011-000000000006', 'Decline Sit-up',                      'abs',        'bodyweight',    'bodyweight_reps'),
  ('20000000-0000-0000-0011-000000000007', 'Pallof Press',                        'abs',        'cable',         'weight_reps')
) as v (id, name, group_slug, equipment, tracking_type)
-- Inner join is safe: a typo in group_slug would drop the row, and the
-- count check below catches it.
join public.muscle_groups mg on mg.slug = v.group_slug;

do $$
begin
  if (select count(*) from public.exercises where user_id is null) <> 90 then
    raise exception 'premade exercise seed: expected 90 rows';
  end if;
end;
$$;
