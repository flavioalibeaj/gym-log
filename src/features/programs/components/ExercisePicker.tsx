import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';

import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { ExerciseListItem } from '@/features/exercises/components/ExerciseListItem';
import { MuscleGroupFilter } from '@/features/exercises/components/MuscleGroupFilter';
import { useExercises, useMuscleGroups } from '@/features/exercises/queries';
import { filterExercises } from '@/features/exercises/search';
import type { PlanDay, PlanExercise } from '@/features/programs/api';
import { ErrorView, InlineError, LoadingView, NotFoundView } from '@/components/state-views';
import { errorMessage } from '@/features/programs/errors';
import {
  useAddPlanExercise,
  usePlan,
  useSwapPlanExercise,
} from '@/features/programs/queries';
import type { PickExerciseParams } from '@/features/programs/schemas';

/** Choose an exercise to add to a day, or to swap in (same muscle group). */
export function ExercisePicker({ params }: { params: PickExerciseParams }) {
  const plan = usePlan(params);
  const exercises = useExercises();
  const muscleGroups = useMuscleGroups();

  if (plan.isPending || exercises.isPending || muscleGroups.isPending) {
    return <LoadingView label="Loading exercises…" />;
  }
  if (plan.isError || exercises.isError || muscleGroups.isError) {
    return (
      <ErrorView
        message="Couldn't load the exercises."
        onRetry={() => {
          void plan.refetch();
          void exercises.refetch();
          void muscleGroups.refetch();
        }}
      />
    );
  }

  const day = plan.data?.days.find((item) => item.id === params.dayId);
  if (!day) return <NotFoundView message="This day doesn't exist anymore." />;

  const slot =
    params.mode === 'swap' ? day.exercises.find((item) => item.id === params.slotId) : undefined;
  if (params.mode === 'swap' && !slot) {
    return <NotFoundView message="This exercise isn't in the day anymore." />;
  }

  return (
    <PickerContent
      params={params}
      day={day}
      slot={slot}
      exercises={exercises.data}
      muscleGroups={muscleGroups.data}
    />
  );
}

type PickerContentProps = {
  params: PickExerciseParams;
  day: PlanDay;
  slot: PlanExercise | undefined;
  exercises: NonNullable<ReturnType<typeof useExercises>['data']>;
  muscleGroups: NonNullable<ReturnType<typeof useMuscleGroups>['data']>;
};

function PickerContent({ params, day, slot, exercises, muscleGroups }: PickerContentProps) {
  const [query, setQuery] = useState('');
  const [muscleGroupId, setMuscleGroupId] = useState<string | null>(null);
  const add = useAddPlanExercise(params);
  const swap = useSwapPlanExercise(params);

  const isSwap = params.mode === 'swap';
  // Swaps stay within the same primary muscle group (SPEC 3.6).
  const groupFilter = isSwap ? (slot?.muscleGroupId ?? null) : muscleGroupId;
  const candidates = filterExercises(exercises, { query, muscleGroupId: groupFilter }).filter(
    (exercise) => exercise.id !== slot?.exerciseId
  );
  const groupNames = new Map(muscleGroups.map((group) => [group.id, group.name]));
  const pending = add.isPending || swap.isPending;

  const choose = async (exerciseId: string) => {
    if (pending) return;
    try {
      if (isSwap && slot) {
        await swap.mutateAsync({ slotId: slot.id, exerciseId });
      } else {
        await add.mutateAsync({ day, exerciseId });
      }
      router.back();
    } catch {
      // Shown below through the mutation's error state.
    }
  };

  const error = add.error ?? swap.error;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: isSwap ? `Swap ${slot?.exerciseName ?? ''}` : 'Add exercise' }} />
      <View className="gap-3 pb-3 pt-4">
        {isSwap && slot?.muscleGroupId ? (
          <Text variant="muted" className="px-5">
            Showing {groupNames.get(slot.muscleGroupId) ?? 'the same muscle group'} exercises. Sets,
            reps and rest stay the same.
          </Text>
        ) : null}
        <View className="px-5">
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
        {!isSwap ? (
          <MuscleGroupFilter
            muscleGroups={muscleGroups}
            selectedId={muscleGroupId}
            onChange={setMuscleGroupId}
          />
        ) : null}
        {error ? (
          <View className="px-5">
            <InlineError message={errorMessage(error, 'Unable to save. Try again.')} />
          </View>
        ) : null}
      </View>
      <FlatList
        data={candidates}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerClassName="pb-8"
        ListEmptyComponent={
          <Text variant="muted" className="px-5 py-6 text-center">
            No exercises match. Create one in the Exercises tab.
          </Text>
        }
        renderItem={({ item }) => (
          <ExerciseListItem
            exercise={item}
            muscleGroupName={groupNames.get(item.muscle_group_id)}
            onPress={(id) => void choose(id)}
          />
        )}
      />
    </View>
  );
}
