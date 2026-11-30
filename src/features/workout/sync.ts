import type { QueryClient } from '@tanstack/react-query';

import { dashboardKeys } from '@/features/dashboard/queries';
import { exerciseKeys } from '@/features/exercises/queries';
import { historyKeys } from '@/features/history/queries';
import { workoutService, WorkoutServiceError } from '@/features/workout/api';
import { workoutKeys } from '@/features/workout/queries';
import type { WorkoutStore } from '@/features/workout/store';

export type SyncResult = { synced: number; failed: number; offline: boolean };

let running: Promise<SyncResult> | null = null;

/**
 * The upload queue (SPEC 3.10): sends every completed workout that hasn't
 * synced yet, oldest first. Only one run at a time; a second call joins it.
 *
 * - success: the workout is marked synced and the server data is refreshed
 * - offline: stops, everything stays queued for the next attempt
 * - refused by the server: the error is kept and the workout stays queued,
 *   so it's retried on the next run and shown as "couldn't sync"
 */
export function syncPendingWorkouts(store: WorkoutStore, queryClient: QueryClient) {
  running ??= runSync(store, queryClient).finally(() => {
    running = null;
  });
  return running;
}

async function runSync(store: WorkoutStore, queryClient: QueryClient): Promise<SyncResult> {
  const userId = store.currentUserId;
  const result: SyncResult = { synced: 0, failed: 0, offline: false };
  if (!userId) return result;

  const queue = store.getSnapshot().filter((entry) => entry.syncState === 'pending');
  for (const { workout } of queue) {
    // Signed out (or another user signed in) while uploading.
    if (store.currentUserId !== userId) break;
    try {
      await workoutService.syncWorkout(workout);
      store.markSynced(workout.id);
      result.synced += 1;
    } catch (error) {
      if (error instanceof WorkoutServiceError && error.code === 'network_error') {
        result.offline = true;
        break;
      }
      result.failed += 1;
      store.markSyncError(
        workout.id,
        error instanceof WorkoutServiceError ? error.message : 'This workout couldn’t be synced.'
      );
    }
  }

  if (result.synced > 0) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      queryClient.invalidateQueries({ queryKey: workoutKeys.all }),
      queryClient.invalidateQueries({ queryKey: exerciseKeys.recentlyUsed() }),
      queryClient.invalidateQueries({ queryKey: historyKeys.all }),
    ]);
  }
  return result;
}
