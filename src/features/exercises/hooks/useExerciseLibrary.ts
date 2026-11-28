import { useEffect } from 'react';

import { ExercisesServiceError, type Exercise } from '@/features/exercises/api';
import {
  useExercises,
  useMuscleGroups,
  useRecentlyUsed,
  useRecentViews,
} from '@/features/exercises/queries';
import { mergeRecentExerciseIds } from '@/features/exercises/recent-views';
import {
  filterExercises,
  groupByMuscleGroup,
  type ExerciseFilters,
  type ExerciseSection,
} from '@/features/exercises/search';

export const RECENT_SECTION_KEY = 'recent';

/**
 * Everything the library screen shows, derived from the cached queries.
 * Search and filtering run in memory, so they are instant and work offline.
 */
export function useExerciseLibrary(filters: ExerciseFilters) {
  const exercises = useExercises();
  const muscleGroups = useMuscleGroups();
  const recentlyUsed = useRecentlyUsed();
  const recentViews = useRecentViews();

  // Development only: errors that didn't come through the API's error mapping
  // (which logs its own) are logged here, so a failed load is never silent.
  const loadError = exercises.error ?? muscleGroups.error;
  useEffect(() => {
    if (__DEV__ && loadError && !(loadError instanceof ExercisesServiceError)) {
      console.warn('[exercises] Unexpected error while loading the library', loadError);
    }
  }, [loadError]);

  const allExercises = exercises.data ?? [];
  const groups = muscleGroups.data ?? [];
  const muscleGroupNames = new Map(groups.map((group) => [group.id, group.name]));

  const isFiltering = filters.query.trim() !== '' || filters.muscleGroupId !== null;
  const matches = filterExercises(allExercises, filters);

  const sections: ExerciseSection<Exercise>[] = groupByMuscleGroup(matches, groups);

  if (!isFiltering) {
    const byId = new Map(allExercises.map((exercise) => [exercise.id, exercise]));
    const recentIds = mergeRecentExerciseIds(
      recentlyUsed.data ?? [],
      recentViews.data ?? [],
      new Set(byId.keys())
    );
    const recent = recentIds.flatMap((id) => {
      const exercise = byId.get(id);
      return exercise ? [exercise] : [];
    });

    if (recent.length > 0) {
      sections.unshift({ key: RECENT_SECTION_KEY, title: 'Recently used', data: recent });
    }
  }

  return {
    sections,
    muscleGroups: groups,
    muscleGroupNames,
    totalCount: allExercises.length,
    matchCount: matches.length,
    isFiltering,
    isPending: exercises.isPending || muscleGroups.isPending,
    isError: exercises.isError || muscleGroups.isError,
    isRefetching: exercises.isRefetching,
    refetch: () => {
      void exercises.refetch();
      void muscleGroups.refetch();
      void recentlyUsed.refetch();
    },
  };
}
