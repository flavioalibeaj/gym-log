import { router } from 'expo-router';
import { FlatList } from 'react-native';

import { EmptyView, ErrorView, LoadingView } from '@/components/state-views';
import { Text } from '@/components/ui/text';
import { ExerciseListItem } from '@/features/exercises/components/ExerciseListItem';
import { useArchivedExercises, useMuscleGroups } from '@/features/exercises/queries';

/** Archived custom exercises. Open one to restore it. */
export default function ArchivedExercisesScreen() {
  const archived = useArchivedExercises();
  const muscleGroups = useMuscleGroups();
  const groupNames = new Map((muscleGroups.data ?? []).map((group) => [group.id, group.name]));

  if (archived.isPending) return <LoadingView label="Loading archived exercises…" />;
  if (archived.isError) {
    return (
      <ErrorView
        message="Couldn't load your archived exercises."
        onRetry={() => void archived.refetch()}
      />
    );
  }

  return (
    <FlatList
      className="flex-1 bg-background"
      data={archived.data}
      keyExtractor={(item) => item.id}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="pb-8"
      onRefresh={() => void archived.refetch()}
      refreshing={archived.isRefetching}
      ListHeaderComponent={
        <Text variant="muted" className="px-5 pb-2 pt-4">
          Hidden from the library and swaps. Your programs and history still show them.
        </Text>
      }
      ListEmptyComponent={<EmptyView className="py-6" message="No archived exercises." />}
      renderItem={({ item }) => (
        <ExerciseListItem
          exercise={item}
          muscleGroupName={groupNames.get(item.muscle_group_id)}
          onPress={(id) => router.push({ pathname: '/exercises/[id]', params: { id } })}
        />
      )}
    />
  );
}
