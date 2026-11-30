import { onlineManager, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { exerciseNotesQuery, exercisesQuery, muscleGroupsQuery } from '@/features/exercises/queries';
import { profileQuery } from '@/features/profile/queries';
import { activeProgramQuery } from '@/features/programs/queries';
import { programLastSetsQuery } from '@/features/workout/queries';
import { workoutStore } from '@/features/workout/store';
import { syncPendingWorkouts } from '@/features/workout/sync';

type WorkoutSyncContextValue = {
  /** Uploads the queued workouts now. */
  syncNow: () => Promise<void>;
  isSyncing: boolean;
};

const WorkoutSyncContext = createContext<WorkoutSyncContextValue | null>(null);

/**
 * Loads the signed-in user's workouts from the device and keeps the upload
 * queue moving: on sign-in / app start, when the connection comes back and
 * when the app returns to the foreground. While online it also warms the
 * query cache with what an offline workout needs.
 */
export function WorkoutSyncProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;
  const [isSyncing, setIsSyncing] = useState(false);

  const syncNow = useCallback(async () => {
    if (!workoutStore.currentUserId) return;
    setIsSyncing(true);
    try {
      await syncPendingWorkouts(workoutStore, queryClient);
    } finally {
      setIsSyncing(false);
    }
  }, [queryClient]);

  useEffect(() => {
    workoutStore.setUser(userId);
  }, [userId]);

  useEffect(() => {
    if (!userId) return;

    const refresh = () => {
      if (!onlineManager.isOnline()) return;
      void syncNow();
      void warmOfflineCache(queryClient);
    };
    refresh();

    const unsubscribeOnline = onlineManager.subscribe((online) => {
      if (online) refresh();
    });
    const appState = AppState.addEventListener('change', (status) => {
      if (status === 'active') refresh();
    });
    return () => {
      unsubscribeOnline();
      appState.remove();
    };
  }, [userId, syncNow, queryClient]);

  const value = useMemo(() => ({ syncNow, isSyncing }), [syncNow, isSyncing]);
  return <WorkoutSyncContext.Provider value={value}>{children}</WorkoutSyncContext.Provider>;
}

export function useWorkoutSync() {
  const context = useContext(WorkoutSyncContext);
  // Outside the provider (tests of single screens): nothing to sync.
  return context ?? { syncNow: async () => {}, isSyncing: false };
}

/** Prefetches the program, exercises, notes, settings and "last time" into the persisted cache. */
async function warmOfflineCache(queryClient: QueryClient) {
  try {
    await Promise.all([
      queryClient.prefetchQuery(profileQuery()),
      queryClient.prefetchQuery(exercisesQuery()),
      queryClient.prefetchQuery(muscleGroupsQuery()),
      queryClient.prefetchQuery(exerciseNotesQuery()),
    ]);
    const active = await queryClient.fetchQuery(activeProgramQuery());
    if (active) await queryClient.prefetchQuery(programLastSetsQuery(active.id));
  } catch {
    // Best effort: the screens load (and show errors) on their own.
  }
}
