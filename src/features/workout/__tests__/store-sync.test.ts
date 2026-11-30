import { workoutService, WorkoutServiceError } from '@/features/workout/api';
import { endWorkout, toggleSetComplete } from '@/features/workout/session';
import { WorkoutStore } from '@/features/workout/store';
import { syncPendingWorkouts } from '@/features/workout/sync';
import { createTestQueryClient, testWorkout, TEST_USER_ID } from '@/features/workout/test-utils';
import { createMemoryWorkoutDb } from '@/features/workout/local-db';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const NOW = '2026-12-07T17:10:00.000Z';

function completed(id: string, startedAt: string) {
  const workout = testWorkout({ id, startedAt });
  return endWorkout(toggleSetComplete(workout, 'id-1', 'id-2', NOW), '2026-12-07T18:00:00.000Z');
}

beforeEach(() => jest.restoreAllMocks());

describe('WorkoutStore', () => {
  it('survives the app being killed: a new store over the same database resumes the workout', () => {
    const db = createMemoryWorkoutDb();
    const store = new WorkoutStore(db);
    store.setUser(TEST_USER_ID);
    store.put(testWorkout());
    store.update('workout-1', (workout) => toggleSetComplete(workout, 'id-1', 'id-2', NOW));

    const restarted = new WorkoutStore(db);
    restarted.setUser(TEST_USER_ID);
    const entry = restarted.inProgress();
    expect(entry?.workout.id).toBe('workout-1');
    expect(entry?.workout.exercises[0].sets[0].completedAt).toBe(NOW);
    expect(entry?.workout.rest?.totalSeconds).toBe(150);
  });

  it('only shows the signed-in user’s workouts', () => {
    const db = createMemoryWorkoutDb();
    const store = new WorkoutStore(db);
    store.setUser(TEST_USER_ID);
    store.put(testWorkout());

    store.setUser('someone-else');
    expect(store.getSnapshot()).toEqual([]);
    expect(() => store.put(testWorkout())).toThrow();

    store.setUser(TEST_USER_ID);
    expect(store.getSnapshot()).toHaveLength(1);
  });

  it('removes every workout of a deleted account, and only that account', () => {
    const db = createMemoryWorkoutDb();
    const store = new WorkoutStore(db);
    store.setUser('someone-else');
    store.put(testWorkout({ id: 'other-1', userId: 'someone-else' }));
    store.setUser(TEST_USER_ID);
    store.put(testWorkout());
    store.put(completed('workout-2', '2026-12-06T17:00:00.000Z'));

    store.removeAllForUser(TEST_USER_ID);
    expect(store.getSnapshot()).toEqual([]);
    expect(new WorkoutStore(db).getSnapshot()).toEqual([]);

    store.setUser(TEST_USER_ID);
    expect(store.getSnapshot()).toEqual([]);
    store.setUser('someone-else');
    expect(store.getSnapshot().map((entry) => entry.workout.id)).toEqual(['other-1']);
  });

  it('queues completed workouts and drops synced ones on the next start', () => {
    const db = createMemoryWorkoutDb();
    const store = new WorkoutStore(db);
    store.setUser(TEST_USER_ID);
    store.put(completed('w-1', '2026-12-07T17:00:00.000Z'));
    expect(store.get('w-1')?.syncState).toBe('pending');

    store.markSynced('w-1');
    const restarted = new WorkoutStore(db);
    restarted.setUser(TEST_USER_ID);
    expect(restarted.getSnapshot()).toEqual([]);
  });
});

describe('syncPendingWorkouts', () => {
  function setup() {
    const store = new WorkoutStore(createMemoryWorkoutDb());
    store.setUser(TEST_USER_ID);
    store.put(completed('w-1', '2026-12-07T17:00:00.000Z'));
    store.put(completed('w-2', '2026-12-08T17:00:00.000Z'));
    return store;
  }

  it('uploads queued workouts oldest first and refreshes the server data', async () => {
    const store = setup();
    const queryClient = createTestQueryClient();
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const sync = jest.spyOn(workoutService, 'syncWorkout').mockResolvedValue();

    const result = await syncPendingWorkouts(store, queryClient);

    expect(result).toEqual({ synced: 2, failed: 0, offline: false });
    expect(sync.mock.calls.map(([workout]) => workout.id)).toEqual(['w-1', 'w-2']);
    expect(store.get('w-1')?.syncState).toBe('synced');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['dashboard'] });
  });

  it('keeps everything queued while offline', async () => {
    const store = setup();
    jest
      .spyOn(workoutService, 'syncWorkout')
      .mockRejectedValue(new WorkoutServiceError('offline', 'network_error'));

    const result = await syncPendingWorkouts(store, createTestQueryClient());

    expect(result.offline).toBe(true);
    expect(store.get('w-1')).toMatchObject({ syncState: 'pending', syncError: null });
    expect(store.get('w-2')?.syncState).toBe('pending');
  });

  it('keeps a refused workout queued with its error and continues with the next', async () => {
    const store = setup();
    jest
      .spyOn(workoutService, 'syncWorkout')
      .mockRejectedValueOnce(new WorkoutServiceError('Refused', 'rejected'))
      .mockResolvedValueOnce();

    const result = await syncPendingWorkouts(store, createTestQueryClient());

    expect(result).toEqual({ synced: 1, failed: 1, offline: false });
    expect(store.get('w-1')).toMatchObject({ syncState: 'pending', syncError: 'Refused' });
    expect(store.get('w-2')?.syncState).toBe('synced');
  });

  it('runs once at a time', async () => {
    const store = setup();
    const sync = jest.spyOn(workoutService, 'syncWorkout').mockResolvedValue();
    const queryClient = createTestQueryClient();

    await Promise.all([syncPendingWorkouts(store, queryClient), syncPendingWorkouts(store, queryClient)]);
    expect(sync).toHaveBeenCalledTimes(2);
  });
});
