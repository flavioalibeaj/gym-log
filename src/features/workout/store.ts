import { useMemo, useSyncExternalStore } from 'react';

import {
  createSqliteWorkoutDb,
  type LocalWorkoutDb,
  type StoredWorkout,
} from '@/features/workout/local-db';
import type { LocalWorkout } from '@/features/workout/schemas';

/**
 * The signed-in user's workouts on this device, in memory and written through
 * to SQLite on every change. This is device-owned data (the workout in
 * progress and the upload queue), not a copy of server data, so it lives
 * here and not in the query cache.
 */
export class WorkoutStore {
  private userId: string | null = null;
  private entries: readonly StoredWorkout[] = [];
  private listeners = new Set<() => void>();

  constructor(private db: LocalWorkoutDb) {}

  /** Loads the user's workouts (null on sign-out). Synced ones are dropped first. */
  setUser(userId: string | null) {
    if (userId === this.userId) return;
    this.userId = userId;
    if (userId) {
      try {
        this.db.pruneSynced(userId);
        this.entries = this.db.loadAll(userId);
      } catch (error) {
        if (__DEV__) console.warn('[workout] Unable to read workouts on this device', error);
        this.entries = [];
      }
    } else {
      this.entries = [];
    }
    this.emit();
  }

  /**
   * Deletes every workout of the user from this device, including ones in
   * progress or not synced yet. Only for a deleted account (SPEC 3.3).
   */
  removeAllForUser(userId: string) {
    this.db.removeAllForUser(userId);
    if (this.userId === userId) {
      this.entries = [];
      this.emit();
    }
  }

  /** Tests: start over with another database. */
  reset(db: LocalWorkoutDb, userId: string | null = null) {
    this.db = db;
    this.userId = null;
    this.entries = [];
    this.setUser(userId);
  }

  get currentUserId() {
    return this.userId;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.entries;

  get(id: string) {
    return this.entries.find((entry) => entry.workout.id === id) ?? null;
  }

  /** The workout in progress, if any (there's at most one). */
  inProgress() {
    return this.entries.find((entry) => entry.workout.status === 'in_progress') ?? null;
  }

  /** Saves a new or changed workout. Completed workouts join the upload queue. */
  put(workout: LocalWorkout) {
    if (!this.userId || workout.userId !== this.userId) {
      throw new Error('Workouts can only be saved for the signed-in user.');
    }
    const existing = this.get(workout.id);
    const entry: StoredWorkout = {
      workout,
      syncState: syncStateFor(workout, existing),
      syncError: existing?.syncError ?? null,
    };
    this.write(entry);
  }

  /** Applies a change to a stored workout and returns the result. */
  update(id: string, change: (workout: LocalWorkout) => LocalWorkout) {
    const existing = this.get(id);
    if (!existing) return null;
    const next = change(existing.workout);
    if (next !== existing.workout) this.put(next);
    return next;
  }

  markSynced(id: string) {
    const existing = this.get(id);
    if (existing) this.write({ ...existing, syncState: 'synced', syncError: null });
  }

  markSyncError(id: string, message: string) {
    const existing = this.get(id);
    if (existing) this.write({ ...existing, syncError: message });
  }

  remove(id: string) {
    this.db.remove(id);
    this.entries = this.entries.filter((entry) => entry.workout.id !== id);
    this.emit();
  }

  private write(entry: StoredWorkout) {
    // Disk first: if this throws, memory still matches what's saved.
    this.db.save(entry);
    const index = this.entries.findIndex((item) => item.workout.id === entry.workout.id);
    this.entries =
      index === -1
        ? [...this.entries, entry]
        : this.entries.map((item, i) => (i === index ? entry : item));
    this.emit();
  }

  private emit() {
    this.listeners.forEach((listener) => listener());
  }
}

function syncStateFor(workout: LocalWorkout, existing: StoredWorkout | null) {
  if (workout.status !== 'completed') return 'local';
  return existing?.syncState === 'synced' ? 'synced' : 'pending';
}

export const workoutStore = new WorkoutStore(createSqliteWorkoutDb());

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

export function useStoredWorkouts() {
  return useSyncExternalStore(workoutStore.subscribe, workoutStore.getSnapshot, workoutStore.getSnapshot);
}

export function useStoredWorkout(id: string) {
  return useStoredWorkouts().find((entry) => entry.workout.id === id) ?? null;
}

export function useInProgressStored() {
  return useStoredWorkouts().find((entry) => entry.workout.status === 'in_progress') ?? null;
}

/** Completed workouts not uploaded yet. */
export function usePendingWorkouts() {
  const entries = useStoredWorkouts();
  return useMemo(() => entries.filter((entry) => entry.syncState === 'pending'), [entries]);
}

/** Completed workouts on this device: pending and just-synced (until the next start). */
export function useLocalCompletedWorkouts() {
  const entries = useStoredWorkouts();
  return useMemo(
    () =>
      entries.filter((entry) => entry.workout.status === 'completed').map((entry) => entry.workout),
    [entries]
  );
}

/**
 * Whether a workout on this device (in progress or not synced yet) uses the
 * exercise. The server can't see those, so deleting must treat it as used.
 */
export function useExerciseOnDevice(exerciseId: string) {
  return useStoredWorkouts().some(
    (entry) =>
      entry.syncState !== 'synced' &&
      entry.workout.exercises.some(
        (exercise) =>
          exercise.exerciseId === exerciseId || exercise.swappedFromExerciseId === exerciseId
      )
  );
}
