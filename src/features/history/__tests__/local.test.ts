import { mergeExerciseSessions, mergeWorkoutList } from '@/features/history/local';
import { testSession, testWorkoutEntry } from '@/features/history/test-utils';
import { endWorkout, toggleSetComplete, updateSet } from '@/features/workout/session';
import { testWorkout } from '@/features/workout/test-utils';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

/** Push A finished on the device: bench (exercise "id-1") with one "10f" set. */
function finished() {
  let workout = testWorkout();
  workout = updateSet(workout, 'id-1', 'id-2', { weightKg: 100, reps: 10, failedLastRep: true });
  workout = toggleSetComplete(workout, 'id-1', 'id-2', '2026-12-07T17:10:00.000Z');
  return endWorkout(workout, '2026-12-07T18:00:00.000Z');
}

describe('mergeExerciseSessions', () => {
  it('adds completed sessions from the device, newest first', () => {
    const server = [testSession({ id: 'we-old', startedAt: '2026-12-01T17:00:00+00:00' })];
    const merged = mergeExerciseSessions(server, [finished()], 'ex-bench');

    expect(merged.map((session) => session.id)).toEqual(['id-1', 'we-old']);
    expect(merged[0].sets).toEqual([
      expect.objectContaining({ setNumber: 1, weightKg: 100, reps: 10, failedLastRep: true }),
    ]);
  });

  it("doesn't count a session twice once the server has it", () => {
    const server = [testSession({ id: 'id-1', workoutId: 'workout-1' })];
    expect(mergeExerciseSessions(server, [finished()], 'ex-bench')).toHaveLength(1);
  });

  it('ignores workouts in progress and exercises without a completed set', () => {
    expect(mergeExerciseSessions([], [testWorkout()], 'ex-bench')).toEqual([]);
    expect(mergeExerciseSessions([], [finished()], 'ex-fly')).toEqual([]);
  });
});

describe('mergeWorkoutList', () => {
  it('filters local workouts by program and skips ones the server already listed', () => {
    const names = new Map([['program-1', 'My PPL']]);
    expect(mergeWorkoutList([], [finished()], 'program-2', names)).toEqual([]);
    expect(
      mergeWorkoutList([testWorkoutEntry({ id: 'workout-1' })], [finished()], null, names)
    ).toHaveLength(1);

    const [entry] = mergeWorkoutList([], [finished()], 'program-1', names);
    expect(entry).toMatchObject({ programName: 'My PPL', setCount: 1, exerciseCount: 1 });
  });
});
