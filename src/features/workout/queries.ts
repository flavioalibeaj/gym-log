import { queryOptions, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { workoutService } from '@/features/workout/api';
import { mergeLastTime, type LastTimeMap } from '@/features/workout/session';
import { useLocalCompletedWorkouts } from '@/features/workout/store';

export const workoutKeys = {
  all: ['workouts'] as const,
  lastSets: (programId: string) => [...workoutKeys.all, 'last-sets', programId] as const,
};

export const programLastSetsQuery = (programId: string) =>
  queryOptions({
    queryKey: workoutKeys.lastSets(programId),
    queryFn: () => workoutService.getProgramLastSets(programId),
  });

const EMPTY: LastTimeMap = {};

/**
 * "Last time" per exercise in the program (SPEC 3.8): the server's history
 * plus workouts on this device that haven't synced yet. Offline, it uses the
 * cached copy; with no copy it only has the local workouts.
 */
export function useLastTime(programId: string | null) {
  const query = useQuery({ ...programLastSetsQuery(programId ?? ''), enabled: !!programId });
  const local = useLocalCompletedWorkouts();
  const server = query.data;

  const lastTime = useMemo(
    () => (programId ? mergeLastTime(server ?? EMPTY, local, programId) : EMPTY),
    [programId, server, local]
  );
  // Paused (offline) counts as not fetching: nothing should wait for it.
  return { lastTime, isFetching: query.fetchStatus === 'fetching' };
}
