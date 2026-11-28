import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/hooks/useAuth';
import {
  exercisesService,
  type ExerciseInput,
} from '@/features/exercises/api';
import { recentViewsStore } from '@/features/exercises/recent-views';

export const exerciseKeys = {
  all: ['exercises'] as const,
  list: () => [...exerciseKeys.all, 'list'] as const,
  detail: (id: string) => [...exerciseKeys.all, 'detail', id] as const,
  recentlyUsed: () => [...exerciseKeys.all, 'recently-used'] as const,
  recentViews: (userId: string) => [...exerciseKeys.all, 'recent-views', userId] as const,
  note: (exerciseId: string) => [...exerciseKeys.all, 'note', exerciseId] as const,
  notes: () => [...exerciseKeys.all, 'notes'] as const,
  archived: () => [...exerciseKeys.all, 'archived'] as const,
  inUse: (id: string) => [...exerciseKeys.all, 'in-use', id] as const,
  muscleGroups: () => ['muscle-groups'] as const,
};

export const muscleGroupsQuery = () =>
  queryOptions({
    queryKey: exerciseKeys.muscleGroups(),
    queryFn: () => exercisesService.listMuscleGroups(),
    // Fixed premade data.
    staleTime: Infinity,
  });

export const exercisesQuery = () =>
  queryOptions({
    queryKey: exerciseKeys.list(),
    queryFn: () => exercisesService.listExercises(),
  });

export const exerciseQuery = (id: string) =>
  queryOptions({
    queryKey: exerciseKeys.detail(id),
    queryFn: () => exercisesService.getExercise(id),
  });

export const recentlyUsedQuery = () =>
  queryOptions({
    queryKey: exerciseKeys.recentlyUsed(),
    queryFn: () => exercisesService.listRecentlyUsed(),
  });

export const recentViewsQuery = (userId: string) =>
  queryOptions({
    queryKey: exerciseKeys.recentViews(userId),
    queryFn: () => recentViewsStore.read(userId),
    // Local data: only changes through useRecordExerciseView.
    staleTime: Infinity,
  });

export const exerciseNoteQuery = (exerciseId: string) =>
  queryOptions({
    queryKey: exerciseKeys.note(exerciseId),
    queryFn: () => exercisesService.getNote(exerciseId),
  });

export const exerciseNotesQuery = () =>
  queryOptions({
    queryKey: exerciseKeys.notes(),
    queryFn: () => exercisesService.listNotes(),
  });

export const archivedExercisesQuery = () =>
  queryOptions({
    queryKey: exerciseKeys.archived(),
    queryFn: () => exercisesService.listArchivedExercises(),
  });

export const exerciseInUseQuery = (id: string) =>
  queryOptions({
    queryKey: exerciseKeys.inUse(id),
    queryFn: () => exercisesService.isInUse(id),
    // Asked right before deleting, so never trust an old answer.
    staleTime: 0,
  });

export function useMuscleGroups() {
  return useQuery(muscleGroupsQuery());
}

export function useExercises() {
  return useQuery(exercisesQuery());
}

/** Shows the row from the library list right away, then refreshes it. */
export function useExercise(id: string) {
  const queryClient = useQueryClient();
  return useQuery({
    ...exerciseQuery(id),
    initialData: () =>
      queryClient.getQueryData(exercisesQuery().queryKey)?.find((exercise) => exercise.id === id),
    initialDataUpdatedAt: () => queryClient.getQueryState(exerciseKeys.list())?.dataUpdatedAt,
  });
}

export function useRecentlyUsed() {
  return useQuery(recentlyUsedQuery());
}

export function useRecentViews() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  return useQuery({ ...recentViewsQuery(userId), enabled: !!userId });
}

export function useRecordExerciseView() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return (exerciseId: string) => {
    if (!user) return;
    const views = recentViewsStore.record(user.id, exerciseId);
    queryClient.setQueryData(recentViewsQuery(user.id).queryKey, views);
  };
}

export function useExerciseNote(exerciseId: string) {
  return useQuery(exerciseNoteQuery(exerciseId));
}

/** Every note at once, by exercise id (the active workout). */
export function useExerciseNotes() {
  return useQuery(exerciseNotesQuery());
}

export function useArchivedExercises() {
  return useQuery(archivedExercisesQuery());
}

/** Server side only; combine with useExerciseOnDevice for workouts not synced yet. */
export function useExerciseInUse(id: string, enabled: boolean) {
  return useQuery({ ...exerciseInUseQuery(id), enabled });
}

/** Archive (archived: true) or restore (false) a custom exercise. */
export function useSetExerciseArchived() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      archived ? exercisesService.archiveExercise(id) : exercisesService.restoreExercise(id),
    onSuccess: (exercise) => {
      queryClient.setQueryData(exerciseQuery(exercise.id).queryKey, exercise);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: exerciseKeys.list() }),
        queryClient.invalidateQueries({ queryKey: exerciseKeys.archived() }),
      ]);
    },
  });
}

export function useCreateExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ExerciseInput) => exercisesService.createExercise(input),
    onSuccess: (exercise) => {
      queryClient.setQueryData(exerciseQuery(exercise.id).queryKey, exercise);
      return queryClient.invalidateQueries({ queryKey: exerciseKeys.list() });
    },
  });
}

export function useUpdateExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ExerciseInput }) =>
      exercisesService.updateExercise(id, input),
    onSuccess: (exercise) => {
      queryClient.setQueryData(exerciseQuery(exercise.id).queryKey, exercise);
      queryClient.setQueryData(exercisesQuery().queryKey, (list) =>
        list?.map((item) => (item.id === exercise.id ? exercise : item))
      );
      return queryClient.invalidateQueries({ queryKey: exerciseKeys.list() });
    },
  });
}

export function useDeleteExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => exercisesService.deleteExercise(id),
    // The detail query is left alone: the detail screen is still mounted and
    // navigates back on success, and the cached row expires on its own.
    onSuccess: (_result, id) => {
      queryClient.setQueryData(exercisesQuery().queryKey, (list) =>
        list?.filter((item) => item.id !== id)
      );
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: exerciseKeys.list() }),
        // The server archives it instead when it turned out to be in use.
        queryClient.invalidateQueries({ queryKey: exerciseKeys.archived() }),
      ]);
    },
  });
}

export function useSaveExerciseNote(exerciseId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (note: string) => {
      if (!user) throw new Error('Not signed in.');
      return exercisesService.saveNote(user.id, exerciseId, note);
    },
    onSuccess: (note) => {
      queryClient.setQueryData(exerciseNoteQuery(exerciseId).queryKey, note);
      queryClient.setQueryData(exerciseNotesQuery().queryKey, (notes) => {
        if (!notes) return notes;
        const { [exerciseId]: _old, ...rest } = notes;
        return note ? { ...rest, [exerciseId]: note } : rest;
      });
    },
  });
}
