import { testExercise, testExercises } from '@/features/exercises/test-utils';
import { completedReps, formatReps, formatSet, formatSets } from '@/features/workout/format';
import {
  parseDecimalInput,
  parseDurationInput,
  parseLocalWorkout,
  parseRepsInput,
  parseRirInput,
} from '@/features/workout/schemas';
import {
  addSet,
  canUntickSet,
  clearRest,
  adjustRest,
  createWorkout,
  isSetOpen,
  endWorkout,
  mergeLastTime,
  missingSetFields,
  removeLastSet,
  setExerciseSkipped,
  swapExercise,
  toggleSetComplete,
  toSyncPayload,
  updateSet,
  workoutSummary,
  type LastTimeMap,
} from '@/features/workout/session';
import { idSequence, testDays, testWorkout } from '@/features/workout/test-utils';
import { formatWeight, fromDisplayWeight } from '@/features/workout/units';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const LAST_TIME: LastTimeMap = {
  'ex-bench': {
    workoutId: 'old-1',
    startedAt: '2026-11-30T17:00:00+00:00',
    sets: [
      { setNumber: 1, weightKg: 80, reps: 8, durationSeconds: null, distanceM: null, failedLastRep: false, repsUncertain: false },
      { setNumber: 2, weightKg: 80, reps: 7, durationSeconds: null, distanceM: null, failedLastRep: true, repsUncertain: true },
    ],
  },
};

const NOW = '2026-12-07T17:10:00.000Z';

describe('rep markers', () => {
  it('parses typed markers and strips them', () => {
    expect(parseRepsInput('10')).toEqual({ reps: 10, failed: false, uncertain: false });
    expect(parseRepsInput('10f')).toEqual({ reps: 10, failed: true, uncertain: false });
    expect(parseRepsInput('8?')).toEqual({ reps: 8, failed: false, uncertain: true });
    expect(parseRepsInput('10f?')).toEqual({ reps: 10, failed: true, uncertain: true });
    expect(parseRepsInput('10?F')).toEqual({ reps: 10, failed: true, uncertain: true });
    expect(parseRepsInput('')).toEqual({ reps: null, failed: false, uncertain: false });
    expect(parseRepsInput('ten')).toBeNull();
    expect(parseRepsInput('-3')).toBeNull();
  });

  it('formats markers and counts a failed rep as reps − 1', () => {
    expect(formatReps(10, true, false)).toBe('10f');
    expect(formatReps(8, false, true)).toBe('8?');
    expect(formatReps(10, true, true)).toBe('10f?');
    expect(completedReps(10, true)).toBe(9);
    expect(completedReps(10, false)).toBe(10);
  });
});

describe('number inputs', () => {
  it('parses weights, durations and RIR', () => {
    expect(parseDecimalInput('82.5')).toBe(82.5);
    expect(parseDecimalInput('82,5')).toBe(82.5);
    expect(parseDecimalInput('82.')).toBe(82);
    expect(parseDecimalInput('')).toBeNull();
    expect(parseDecimalInput('abc')).toBeUndefined();
    expect(parseDurationInput('90')).toBe(90);
    expect(parseDurationInput('1:30')).toBe(90);
    expect(parseDurationInput('1:75')).toBeUndefined();
    expect(parseRirInput('2')).toBe(2);
    expect(parseRirInput('11')).toBeUndefined();
  });

  it('stores kg and shows the user’s unit', () => {
    expect(formatWeight(fromDisplayWeight(225, 'lb'), 'lb')).toBe('225');
    expect(formatWeight(82.5, 'kg')).toBe('82.5');
    expect(
      formatSets(LAST_TIME['ex-bench'].sets, 'weight_reps', 'kg')
    ).toBe('80 kg × 8, 80 kg × 7f?');
    expect(
      formatSet(
        { weightKg: 10, reps: 6, durationSeconds: null, distanceM: null, failedLastRep: false, repsUncertain: false },
        'bodyweight_reps',
        'kg'
      )
    ).toBe('+10 kg × 6');
  });
});

describe('createWorkout', () => {
  it('copies the day with this week’s sets and last time’s values, without markers', () => {
    const workout = testWorkout({}, LAST_TIME);
    const [bench, fly, pullup] = workout.exercises;

    expect(workout.status).toBe('in_progress');
    expect(workout.programDayId).toBe('day-a');
    expect(bench.plannedSets).toBe(4);
    expect(bench.sets.map((set) => [set.weightKg, set.reps])).toEqual([
      [80, 8],
      [80, 7],
      [80, 7],
      [80, 7],
    ]);
    expect(bench.sets.some((set) => set.failedLastRep || set.repsUncertain)).toBe(false);
    expect(fly.sets).toHaveLength(3);
    expect(fly.sets[0].weightKg).toBeNull();
    expect(pullup.trackingType).toBe('weight_reps');
    expect(pullup.programExerciseId).toBe('slot-pullup');
  });

  it('follows the set progression for the week', () => {
    const week4 = createWorkout({
      id: 'w',
      userId: 'user-1',
      programId: 'program-1',
      day: testDays[0],
      week: 4,
      exercises: testExercises,
      lastTime: {},
      now: NOW,
      newId: idSequence(),
    });
    // Cable Chest Fly gets its 4th set from week 4.
    expect(week4.exercises[1].plannedSets).toBe(4);
    expect(week4.exercises[1].sets).toHaveLength(4);
    expect(testWorkout().exercises[1].plannedSets).toBe(3);
  });

  it('round-trips through the stored JSON and rejects broken data', () => {
    const workout = testWorkout();
    expect(parseLocalWorkout(JSON.stringify(workout))).toEqual(workout);
    expect(parseLocalWorkout('{"id":1}')).toBeNull();
    expect(parseLocalWorkout('not json')).toBeNull();
  });
});

describe('logging', () => {
  it('starts the rest timer with the exercise’s rest when a set is completed', () => {
    const workout = testWorkout();
    const bench = workout.exercises[0];
    const next = toggleSetComplete(workout, bench.id, bench.sets[0].id, NOW);

    expect(next.exercises[0].sets[0].completedAt).toBe(NOW);
    expect(next.rest).toEqual({
      endsAt: '2026-12-07T17:12:30.000Z',
      totalSeconds: 150,
      notificationId: null,
      setId: bench.sets[0].id,
    });

    // Un-ticking during its rest also ends the rest.
    const undone = toggleSetComplete(next, bench.id, bench.sets[0].id, NOW);
    expect(undone.exercises[0].sets[0].completedAt).toBeNull();
    expect(undone.rest).toBeNull();
  });

  it('locks a set once its rest is over, skipped or replaced', () => {
    const bench = testWorkout().exercises[0];
    const [set1, set2] = bench.sets;
    const ticked = toggleSetComplete(testWorkout(), bench.id, set1.id, NOW);
    const restOver = '2026-12-07T17:12:30.000Z';

    expect(canUntickSet(ticked, set1.id, NOW)).toBe(true);
    expect(canUntickSet(ticked, set1.id, restOver)).toBe(false);
    expect(toggleSetComplete(ticked, bench.id, set1.id, restOver)).toBe(ticked);
    expect(canUntickSet(clearRest(ticked), set1.id, NOW)).toBe(false);

    const next = toggleSetComplete(ticked, bench.id, set2.id, NOW);
    expect(canUntickSet(next, set1.id, NOW)).toBe(false);
    expect(canUntickSet(next, set2.id, NOW)).toBe(true);
    // ±15s keeps the set it belongs to.
    expect(adjustRest(next, 15, NOW).rest?.setId).toBe(set2.id);
  });

  it('adjusts and clears the rest', () => {
    const workout = toggleSetComplete(testWorkout(), 'id-1', 'id-2', NOW);
    expect(adjustRest(workout, 15, NOW).rest?.endsAt).toBe('2026-12-07T17:12:45.000Z');
    expect(adjustRest(workout, -150, NOW).rest).toBeNull();
  });

  it('opens the sets in order', () => {
    const bench = testWorkout().exercises[0];
    const [set1, set2] = bench.sets;
    expect(updateSet(testWorkout(), bench.id, set2.id, { reps: 8 }).exercises[0].sets[1].reps).toBeNull();
    expect(toggleSetComplete(testWorkout(), bench.id, set2.id, NOW).exercises[0].sets[1].completedAt).toBeNull();

    const ticked = toggleSetComplete(testWorkout(), bench.id, set1.id, NOW);
    expect(isSetOpen(ticked.exercises[0], set1.id)).toBe(true);
    expect(isSetOpen(ticked.exercises[0], set2.id)).toBe(true);
    expect(isSetOpen(ticked.exercises[0], bench.sets[2].id)).toBe(false);
  });

  it('only allows "f" with at least one rep', () => {
    const workout = updateSet(testWorkout(), 'id-1', 'id-2', { reps: 0, failedLastRep: true });
    expect(workout.exercises[0].sets[0].failedLastRep).toBe(false);
  });

  it('adds and removes set rows', () => {
    const workout = testWorkout();
    const sets = workout.exercises[0].sets.map((set, i) =>
      i === 3 ? { ...set, weightKg: 90, reps: 5, failedLastRep: true } : set
    );
    const filled = { ...workout, exercises: [{ ...workout.exercises[0], sets }, ...workout.exercises.slice(1)] };
    const added = addSet(filled, 'id-1', idSequence('new'));
    const last = added.exercises[0].sets.at(-1);
    expect(last).toMatchObject({ id: 'new-1', setNumber: 5, weightKg: 90, reps: 5, failedLastRep: false });
    expect(removeLastSet(added, 'id-1').exercises[0].sets).toHaveLength(4);
  });

  it('swaps an exercise and records what it replaced', () => {
    const workout = toggleSetComplete(testWorkout(), 'id-1', 'id-2', NOW);
    const incline = testExercise({ id: 'ex-incline', name: 'Incline Dumbbell Press' });
    const swapped = swapExercise(workout, 'id-1', incline, undefined, idSequence('s'));
    const exercise = swapped.exercises[0];

    expect(exercise).toMatchObject({
      exerciseId: 'ex-incline',
      exerciseName: 'Incline Dumbbell Press',
      swappedFromExerciseId: 'ex-bench',
      plannedSets: 4,
      repMin: 5,
      restSeconds: 150,
    });
    expect(exercise.sets).toHaveLength(4);
    expect(exercise.sets.every((set) => set.completedAt === null)).toBe(true);

    const back = swapExercise(swapped, 'id-1', testExercise({ id: 'ex-bench', name: 'Barbell Bench Press' }), undefined, idSequence('b'));
    expect(back.exercises[0].swappedFromExerciseId).toBeNull();
  });
});

describe('missingSetFields', () => {
  const set = testWorkout().exercises[0].sets[0];
  const empty = { ...set, weightKg: null, reps: null, durationSeconds: null, distanceM: null };

  it('asks for the fields of the tracking type', () => {
    expect(missingSetFields(empty, 'weight_reps')).toEqual(['weight', 'reps']);
    expect(missingSetFields(empty, 'bodyweight_reps')).toEqual(['reps']);
    expect(missingSetFields(empty, 'assisted_reps')).toEqual(['weight', 'reps']);
    expect(missingSetFields(empty, 'time')).toEqual(['duration']);
    expect(missingSetFields(empty, 'distance_time')).toEqual(['distance', 'duration']);
  });

  it('counts zero as entered', () => {
    expect(missingSetFields({ ...empty, weightKg: 0, reps: 0 }, 'weight_reps')).toEqual([]);
  });
});

describe('ending', () => {
  it('summarises and builds the sync payload with completed sets only', () => {
    let workout = testWorkout();
    workout = updateSet(workout, 'id-1', 'id-2', { weightKg: 80, reps: 10, failedLastRep: true });
    workout = toggleSetComplete(workout, 'id-1', 'id-2', NOW);
    workout = setExerciseSkipped(workout, 'id-6', true);
    workout = endWorkout(workout, '2026-12-07T18:05:00.000Z');

    expect(workout.status).toBe('completed');
    expect(workout.rest).toBeNull();
    expect(workoutSummary(workout, NOW)).toEqual({
      durationMs: 65 * 60_000,
      sets: 1,
      exercises: 1,
      skipped: 2,
    });

    const payload = toSyncPayload(workout) as {
      exercises: { status: string; sets: { set_number: number; failed_last_rep: boolean }[] }[];
    };
    expect(payload.exercises.map((exercise) => exercise.status)).toEqual(['done', 'skipped', 'skipped']);
    expect(payload.exercises[0].sets).toEqual([
      expect.objectContaining({ set_number: 1, failed_last_rep: true, weight_kg: 80, reps: 10 }),
    ]);
    expect(payload.exercises[1].sets).toEqual([]);
  });

  it('never ends before it started', () => {
    expect(endWorkout(testWorkout(), '2026-12-07T16:00:00.000Z').endedAt).toBe('2026-12-07T17:00:00.000Z');
  });
});

describe('mergeLastTime', () => {
  it('prefers a newer workout of the same program that is still on the device', () => {
    let local = testWorkout({ id: 'local-1', startedAt: '2026-12-07T17:00:00.000Z' });
    local = updateSet(local, 'id-1', 'id-2', { weightKg: 85, reps: 6 });
    local = endWorkout(toggleSetComplete(local, 'id-1', 'id-2', NOW), NOW);
    const other = { ...local, id: 'other', programId: 'program-2' };

    const merged = mergeLastTime(LAST_TIME, [local, other], 'program-1');
    expect(merged['ex-bench'].workoutId).toBe('local-1');
    expect(merged['ex-bench'].sets).toEqual([expect.objectContaining({ weightKg: 85, reps: 6 })]);
    expect(merged['ex-fly']).toBeUndefined();

    expect(mergeLastTime(LAST_TIME, [other], 'program-1')['ex-bench'].workoutId).toBe('old-1');
  });
});
