import { z } from 'zod';

import type { RecentlyUsedExercise } from '@/features/exercises/api';

/**
 * Exercises the user opened recently, kept on the device (not synced). Together
 * with the exercises from logged workouts they make up "Recently used".
 *
 * Stored in the expo-sqlite localStorage that `src/lib/supabase.ts` installs.
 */

export const MAX_RECENT_VIEWS = 10;

const recentViewsSchema = z.array(
  z.object({ exerciseId: z.string().min(1), viewedAt: z.string().min(1) })
);

export type RecentView = z.infer<typeof recentViewsSchema>[number];

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function storageKey(userId: string) {
  return `gymlog:recent-exercises:${userId}`;
}

function defaultStorage(): KeyValueStorage | null {
  return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
}

export const recentViewsStore = {
  read(userId: string, storage = defaultStorage()): RecentView[] {
    const raw = storage?.getItem(storageKey(userId));
    if (!raw) return [];

    try {
      const parsed = recentViewsSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : [];
    } catch {
      return [];
    }
  },

  /** Moves the exercise to the front and keeps the newest MAX_RECENT_VIEWS. */
  record(
    userId: string,
    exerciseId: string,
    now = new Date(),
    storage = defaultStorage()
  ): RecentView[] {
    const next = [
      { exerciseId, viewedAt: now.toISOString() },
      ...this.read(userId, storage).filter((view) => view.exerciseId !== exerciseId),
    ].slice(0, MAX_RECENT_VIEWS);

    storage?.setItem(storageKey(userId), JSON.stringify(next));
    return next;
  },

  /** Forgets the user's recent views on this device (account deleted). */
  clear(userId: string, storage = defaultStorage()) {
    storage?.removeItem(storageKey(userId));
  },
};

/**
 * Merges logged and viewed exercises, newest first, one entry per exercise.
 * Ids missing from `availableIds` (archived, deleted) are dropped.
 */
export function mergeRecentExerciseIds(
  logged: readonly RecentlyUsedExercise[],
  viewed: readonly RecentView[],
  availableIds: ReadonlySet<string>,
  limit = 8
): string[] {
  const latest = new Map<string, number>();

  const add = (exerciseId: string, at: string) => {
    if (!availableIds.has(exerciseId)) return;
    const time = Date.parse(at);
    if (Number.isNaN(time)) return;
    const previous = latest.get(exerciseId);
    if (previous === undefined || time > previous) latest.set(exerciseId, time);
  };

  logged.forEach((item) => add(item.exerciseId, item.lastUsedAt));
  viewed.forEach((item) => add(item.exerciseId, item.viewedAt));

  return [...latest.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([exerciseId]) => exerciseId);
}
