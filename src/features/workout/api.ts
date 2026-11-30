import type { PostgrestError } from '@supabase/supabase-js';

import type { LocalWorkout } from '@/features/workout/schemas';
import { toSyncPayload, type LastTimeMap } from '@/features/workout/session';
import { supabase } from '@/lib/supabase';

export type WorkoutServiceErrorCode = 'network_error' | 'rejected' | 'unexpected';

export class WorkoutServiceError extends Error {
  constructor(
    message: string,
    readonly code: WorkoutServiceErrorCode = 'unexpected'
  ) {
    super(message);
    this.name = 'WorkoutServiceError';
  }
}

const OFFLINE_MESSAGE = "You're offline. It will sync when you're back online.";

function mapError(error: PostgrestError, fallback: string): WorkoutServiceError {
  // Development only. `details` is left out on purpose: it can contain row values.
  if (__DEV__) {
    console.warn(`[workout] ${fallback}`, { code: error.code, message: error.message, hint: error.hint });
  }
  const message = error.message.toLowerCase();
  if (message.includes('network') || message.includes('fetch')) {
    return new WorkoutServiceError(OFFLINE_MESSAGE, 'network_error');
  }
  // A Postgres error code means the server looked at the workout and refused it.
  if (error.code && /^[0-9A-Z]{5}$/.test(error.code)) {
    return new WorkoutServiceError(fallback, 'rejected');
  }
  return new WorkoutServiceError(fallback);
}

/** Errors thrown by fetch itself instead of returned (no PostgrestError). */
function mapThrown(error: unknown, fallback: string): WorkoutServiceError {
  if (error instanceof WorkoutServiceError) return error;
  // fetch rejects with a TypeError ("Network request failed") when there's no connection.
  if (error instanceof TypeError) return new WorkoutServiceError(OFFLINE_MESSAGE, 'network_error');
  return new WorkoutServiceError(fallback);
}

export const workoutService = {
  /** Uploads one completed workout. Safe to retry: the server ignores a workout it already has. */
  async syncWorkout(workout: LocalWorkout): Promise<void> {
    try {
      const { error } = await supabase.rpc('sync_workout', { p_workout: toSyncPayload(workout) });
      if (error) throw mapError(error, 'This workout couldn’t be saved to your account.');
    } catch (error) {
      throw mapThrown(error, 'This workout couldn’t be saved to your account.');
    }
  },

  /** "Last time" for every exercise done in the program, by exercise id. */
  async getProgramLastSets(programId: string): Promise<LastTimeMap> {
    const { data, error } = await supabase.rpc('program_last_sets', { p_program_id: programId });

    if (error) throw mapError(error, 'Unable to load your last sessions.');

    const result: LastTimeMap = {};
    for (const row of data) {
      const entry = (result[row.exercise_id] ??= {
        workoutId: row.workout_id,
        startedAt: row.started_at,
        sets: [],
      });
      entry.sets.push({
        setNumber: row.set_number,
        // Table-returning RPCs are typed as non-null, but these columns can be null.
        weightKg: row.weight_kg ?? null,
        reps: row.reps ?? null,
        durationSeconds: row.duration_seconds ?? null,
        distanceM: row.distance_m ?? null,
        failedLastRep: row.failed_last_rep ?? false,
        repsUncertain: row.reps_uncertain ?? false,
      });
    }
    return result;
  },
};
