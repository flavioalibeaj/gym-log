import { useState } from 'react';
import { FlatList, View } from 'react-native';

import { EmptyView } from '@/components/state-views';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import type { Exercise } from '@/features/exercises/api';
import { ExerciseListItem } from '@/features/exercises/components/ExerciseListItem';
import { useExercises, useMuscleGroups } from '@/features/exercises/queries';
import { filterExercises } from '@/features/exercises/search';
import { Sheet } from '@/features/workout/components/Sheet';
import type { LocalExercise } from '@/features/workout/schemas';

type SwapExerciseSheetProps = {
  exercise: LocalExercise;
  onChoose: (replacement: Exercise) => void;
  onClose: () => void;
};

/** Exercises with the same primary muscle group, premade and the user's own, with search. */
export function SwapExerciseSheet({ exercise, onChoose, onClose }: SwapExerciseSheetProps) {
  const [query, setQuery] = useState('');
  const exercises = useExercises();
  const muscleGroups = useMuscleGroups();

  const groupNames = new Map((muscleGroups.data ?? []).map((group) => [group.id, group.name]));
  const groupName = exercise.muscleGroupId ? groupNames.get(exercise.muscleGroupId) : undefined;
  const candidates = filterExercises(exercises.data ?? [], {
    query,
    muscleGroupId: exercise.muscleGroupId,
  }).filter((item) => item.id !== exercise.exerciseId);

  let empty = 'No exercises match.';
  if (exercises.isPending) empty = 'Loading exercises…';
  else if (exercises.isError) empty = 'Couldn’t load the exercises. Check your connection.';

  return (
    <Sheet visible tall title={`Swap ${exercise.exerciseName}`} onClose={onClose}>
      <View className="gap-2 px-5">
        <Text variant="muted">
          {groupName ? `${groupName} exercises. ` : ''}Sets, reps and rest stay the same.
        </Text>
        <Input
          accessibilityLabel="Search exercises"
          autoCapitalize="none"
          autoCorrect={false}
          className="h-11"
          onChangeText={setQuery}
          placeholder="Search exercises"
          returnKeyType="search"
          value={query}
        />
      </View>
      <FlatList
        data={candidates}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="pb-8"
        ListEmptyComponent={
          <EmptyView
            className="py-6"
            message={empty}
            actionLabel={exercises.isError ? 'Try again' : undefined}
            onAction={exercises.isError ? () => void exercises.refetch() : undefined}
          />
        }
        renderItem={({ item }) => (
          <ExerciseListItem
            exercise={item}
            muscleGroupName={groupNames.get(item.muscle_group_id)}
            onPress={() => onChoose(item)}
          />
        )}
      />
    </Sheet>
  );
}
