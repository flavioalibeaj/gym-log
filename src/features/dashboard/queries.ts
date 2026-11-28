import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { dashboardService } from '@/features/dashboard/api';
import { programKeys } from '@/features/programs/queries';

export const dashboardKeys = {
  all: ['dashboard'] as const,
  weekWorkouts: (programId: string, week: number) =>
    [...dashboardKeys.all, 'week-workouts', programId, week] as const,
  lastProgramWorkout: (programId: string) =>
    [...dashboardKeys.all, 'last-program-workout', programId] as const,
  lastSession: () => [...dashboardKeys.all, 'last-session'] as const,
  skips: (programId: string, week: number) => [...dashboardKeys.all, 'skips', programId, week] as const,
};

export const weekWorkoutsQuery = (programId: string, week: number) =>
  queryOptions({
    queryKey: dashboardKeys.weekWorkouts(programId, week),
    queryFn: () => dashboardService.listWeekWorkouts(programId, week),
  });

export const lastProgramWorkoutQuery = (programId: string) =>
  queryOptions({
    queryKey: dashboardKeys.lastProgramWorkout(programId),
    queryFn: () => dashboardService.getLastProgramWorkout(programId),
  });

export const lastSessionQuery = () =>
  queryOptions({
    queryKey: dashboardKeys.lastSession(),
    queryFn: () => dashboardService.getLastSession(),
  });

export const skipsQuery = (programId: string, week: number) =>
  queryOptions({
    queryKey: dashboardKeys.skips(programId, week),
    queryFn: () => dashboardService.listSkippedDayIds(programId, week),
  });

/** `programId` is null while there's no active program. */
export function useWeekWorkouts(programId: string | null, week: number, enabled: boolean) {
  return useQuery({ ...weekWorkoutsQuery(programId ?? '', week), enabled: !!programId && enabled });
}

export function useLastProgramWorkout(programId: string | null, enabled: boolean) {
  return useQuery({ ...lastProgramWorkoutQuery(programId ?? ''), enabled: !!programId && enabled });
}

export function useSkips(programId: string | null, week: number, enabled: boolean) {
  return useQuery({ ...skipsQuery(programId ?? '', week), enabled: !!programId && enabled });
}

export function useLastSession() {
  return useQuery(lastSessionQuery());
}

export function useSkipDay(programId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ dayId, week }: { dayId: string; week: number }) =>
      dashboardService.skipDay(dayId, week),
    onSuccess: (_data, { week }) =>
      queryClient.invalidateQueries({ queryKey: dashboardKeys.skips(programId, week) }),
  });
}

export function useFinishProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => dashboardService.finishProgram(id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: programKeys.all }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      ]),
  });
}
