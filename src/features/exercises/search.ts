import type { Exercise, MuscleGroup } from '@/features/exercises/api';

export type ExerciseFilters = {
  query: string;
  muscleGroupId: string | null;
};

/** Lowercase, no accents, punctuation as spaces: "Pull-up" and "pull up" match. */
export function normalizeSearchText(text: string) {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Every word of the query must appear in the name, in any order. */
export function filterExercises<T extends Pick<Exercise, 'name' | 'muscle_group_id'>>(
  exercises: readonly T[],
  { query, muscleGroupId }: ExerciseFilters
): T[] {
  const words = normalizeSearchText(query).split(' ').filter(Boolean);

  return exercises.filter((exercise) => {
    if (muscleGroupId && exercise.muscle_group_id !== muscleGroupId) return false;
    if (words.length === 0) return true;

    const name = normalizeSearchText(exercise.name);
    return words.every((word) => name.includes(word));
  });
}

export type ExerciseSection<T> = {
  key: string;
  title: string;
  data: T[];
};

/** Groups exercises by muscle group (in sort order), sorted by name, skipping empty groups. */
export function groupByMuscleGroup<T extends Pick<Exercise, 'name' | 'muscle_group_id'>>(
  exercises: readonly T[],
  muscleGroups: readonly MuscleGroup[]
): ExerciseSection<T>[] {
  const byGroup = new Map<string, T[]>();
  for (const exercise of exercises) {
    const list = byGroup.get(exercise.muscle_group_id) ?? [];
    list.push(exercise);
    byGroup.set(exercise.muscle_group_id, list);
  }

  return [...muscleGroups]
    .sort((a, b) => a.sort_order - b.sort_order)
    .flatMap((group) => {
      const data = byGroup.get(group.id);
      if (!data?.length) return [];
      return [
        {
          key: group.id,
          title: group.name,
          data: [...data].sort((a, b) => a.name.localeCompare(b.name)),
        },
      ];
    });
}
