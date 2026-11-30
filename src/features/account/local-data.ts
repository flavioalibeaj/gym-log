import { recentViewsStore } from '@/features/exercises/recent-views';
import { workoutStore } from '@/features/workout/store';

/**
 * Removes what this device keeps for a deleted account (SPEC 3.3): workouts
 * in SQLite (in progress or not synced) and recently viewed exercises. The
 * query cache and its saved copy are cleared by signing out.
 * Best effort: the account is already gone, so a failure here must not stop sign-out.
 */
export function clearLocalUserData(userId: string) {
  try {
    workoutStore.removeAllForUser(userId);
  } catch (error) {
    if (__DEV__) console.warn('[account] Unable to remove workouts on this device', error);
  }
  try {
    recentViewsStore.clear(userId);
  } catch (error) {
    if (__DEV__) console.warn('[account] Unable to remove recent exercises', error);
  }
}
