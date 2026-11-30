import { infiniteQueryOptions, queryOptions, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import {
  historyService,
  WORKOUTS_PAGE_SIZE,
  type WorkoutDetail,
  type WorkoutFilters,
} from '@/features/history/api';
import {
  mergeExerciseSessions,
  mergeProgramCounts,
  mergeWorkoutList,
  toWorkoutDetail,
} from '@/features/history/local';
import { useLocalCompletedWorkouts, usePendingWorkouts } from '@/features/workout/store';

export const historyKeys = {
  all: ['history'] as const,
  workoutLists: () => [...historyKeys.all, 'workouts'] as const,
  workouts: (filters: WorkoutFilters) => [...historyKeys.workoutLists(), filters] as const,
  workout: (id: string) => [...historyKeys.all, 'workout', id] as const,
  programs: () => [...historyKeys.all, 'programs'] as const,
  exercise: (exerciseId: string) => [...historyKeys.all, 'exercise', exerciseId] as const,
};

export const workoutHistoryQuery = (filters: WorkoutFilters) =>
  infiniteQueryOptions({
    queryKey: historyKeys.workouts(filters),
    queryFn: ({ pageParam }) => historyService.listWorkouts(filters, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, _pages, lastPageParam) =>
      lastPage.length < WORKOUTS_PAGE_SIZE ? undefined : lastPageParam + 1,
  });

export const workoutDetailQuery = (id: string) =>
  queryOptions({
    queryKey: historyKeys.workout(id),
    queryFn: () => historyService.getWorkout(id),
  });

export const programHistoryQuery = () =>
  queryOptions({
    queryKey: historyKeys.programs(),
    queryFn: () => historyService.listPrograms(),
  });

export const exerciseHistoryQuery = (exerciseId: string) =>
  queryOptions({
    queryKey: historyKeys.exercise(exerciseId),
    queryFn: () => historyService.getExerciseHistory(exerciseId),
  });

/** Programs with their workout counts, including workouts waiting to sync. */
export function useProgramHistory() {
  const query = useQuery(programHistoryQuery());
  const pending = usePendingWorkouts();
  const programs = useMemo(
    () =>
      query.data
        ? mergeProgramCounts(
            query.data,
            pending.map((entry) => entry.workout)
          )
        : undefined,
    [query.data, pending]
  );
  return { ...query, programs };
}

/** Program names by id, for workouts that only exist on the device. */
function useProgramNames() {
  const { data } = useQuery(programHistoryQuery());
  return useMemo(() => new Map((data ?? []).map((program) => [program.id, program.name])), [data]);
}

/** Completed workouts, newest first, with the ones on this device merged in. */
export function useWorkoutHistory(filters: WorkoutFilters) {
  const query = useInfiniteQuery(workoutHistoryQuery(filters));
  const local = useLocalCompletedWorkouts();
  const names = useProgramNames();
  const pages = query.data?.pages;

  const workouts = useMemo(
    () => mergeWorkoutList(pages?.flat() ?? [], local, filters.programId, names),
    [pages, local, filters.programId, names]
  );
  return { ...query, workouts };
}

/**
 * One workout. A workout still on this device is shown from there (it may not
 * be on the server yet); otherwise it's loaded from the server.
 */
export function useWorkoutDetail(id: string) {
  const local = useLocalCompletedWorkouts().find((workout) => workout.id === id);
  const names = useProgramNames();
  const query = useQuery({ ...workoutDetailQuery(id), enabled: !local });

  const localDetail = useMemo<WorkoutDetail | null>(
    () =>
      local
        ? toWorkoutDetail(local, local.programId ? (names.get(local.programId) ?? null) : null)
        : null,
    [local, names]
  );
  return { ...query, localDetail };
}

/** Every completed session of an exercise, with the ones on this device merged in. */
export function useExerciseHistory(exerciseId: string) {
  const query = useQuery(exerciseHistoryQuery(exerciseId));
  const local = useLocalCompletedWorkouts();
  const sessions = useMemo(
    () => mergeExerciseSessions(query.data ?? [], local, exerciseId),
    [query.data, local, exerciseId]
  );
  return { ...query, sessions };
}
