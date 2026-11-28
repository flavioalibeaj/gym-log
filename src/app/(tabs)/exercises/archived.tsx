import { router } from 'expo-router';
import { ActivityIndicator, FlatList, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { ExerciseListItem } from '@/features/exercises/components/ExerciseListItem';
import { useArchivedExercises, useMuscleGroups } from '@/features/exercises/queries';

/** Archived custom exercises. Open one to restore it. */
export default function ArchivedExercisesScreen() {
  const archived = useArchivedExercises();
  const muscleGroups = useMuscleGroups();
  const groupNames = new Map((muscleGroups.data ?? []).map((group) => [group.id, group.name]));

  if (archived.isPending) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background">
        <ActivityIndicator />
        <Text variant="muted">Loading archived exercises…</Text>
      </View>
    );
  }
  if (archived.isError) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background px-8">
        <Text className="text-center">Couldn&apos;t load your archived exercises.</Text>
        <Button variant="outline" accessibilityLabel="Try again" onPress={() => void archived.refetch()}>
          <Text>Try again</Text>
        </Button>
      </View>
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
      ListEmptyComponent={
        <Text variant="muted" className="px-5 py-6 text-center">
          No archived exercises.
        </Text>
      }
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
