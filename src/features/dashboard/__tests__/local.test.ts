import { mergeLastProgramWorkout, mergeLastSession, mergeWeekWorkouts } from '@/features/dashboard/local';
import { testLastSession } from '@/features/dashboard/test-utils';
import { endWorkout, toggleSetComplete } from '@/features/workout/session';
import { testWorkout } from '@/features/workout/test-utils';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

function completed(id: string, startedAt: string, programId = 'program-1') {
  const workout = toggleSetComplete(testWorkout({ id, startedAt, programId }), 'id-1', 'id-2', startedAt);
  return endWorkout(workout, startedAt);
}

describe('dashboard with workouts on the device', () => {
  it('adds local workouts of the same program and week', () => {
    const local = [
      completed('a', '2026-12-08T10:00:00.000Z'),
      completed('b', '2026-12-08T11:00:00.000Z', 'program-2'),
      { ...completed('c', '2026-12-15T10:00:00.000Z'), programWeek: 2 },
      { ...testWorkout({ id: 'in-progress' }) },
    ];
    const merged = mergeWeekWorkouts([], local, 'program-1', 1);
    expect(merged).toEqual([{ programDayId: 'day-a', programWeek: 1, date: '2026-12-08' }]);
  });

  it('uses the newest program workout from either source (next in sequence)', () => {
    const server = { programDayId: 'day-b', programWeek: 1, date: '2026-12-06' };
    expect(mergeLastProgramWorkout(server, [], 'program-1')).toBe(server);
    expect(mergeLastProgramWorkout(server, [completed('a', '2026-12-08T10:00:00.000Z')], 'program-1')).toEqual({
      programDayId: 'day-a',
      programWeek: 1,
      date: '2026-12-08',
    });
    expect(mergeLastProgramWorkout(null, [completed('a', '2026-12-08T10:00:00.000Z', 'other')], 'program-1')).toBeNull();
  });

  it('shows the newest last session with its completed set count', () => {
    const server = testLastSession({ startedAt: '2026-12-06T17:00:00.000Z' });
    const local = completed('a', '2026-12-08T10:00:00.000Z');
    expect(mergeLastSession(server, [local])).toMatchObject({ id: 'a', dayName: 'Push A', setCount: 1 });
    expect(mergeLastSession(testLastSession({ startedAt: '2026-12-09T10:00:00.000Z' }), [local])?.id).toBe(
      'workout-1'
    );
  });
});
