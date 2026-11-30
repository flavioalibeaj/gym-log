import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, SectionList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyView, ErrorView, LoadingView } from '@/components/state-views';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { ExerciseListItem } from '@/features/exercises/components/ExerciseListItem';
import { MuscleGroupFilter } from '@/features/exercises/components/MuscleGroupFilter';
import { useExerciseLibrary } from '@/features/exercises/hooks/useExerciseLibrary';

export default function ExerciseLibraryScreen() {
  const [query, setQuery] = useState('');
  const [muscleGroupId, setMuscleGroupId] = useState<string | null>(null);
  const library = useExerciseLibrary({ query, muscleGroupId });

  const openExercise = (id: string) => {
    router.push({ pathname: '/exercises/[id]', params: { id } });
  };

  const createExercise = () => {
    const name = query.trim();
    router.push({ pathname: '/exercises/new', params: name ? { name } : {} });
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'left', 'right']}>
      <View className="gap-3 pb-3 pt-4">
        <View className="flex-row items-center justify-between gap-3 px-5">
          <Text variant="h3">
            Exercises
          </Text>
          <Button
            variant="outline"
            accessibilityLabel="New exercise"
            className="min-h-11"
            onPress={createExercise}>
            <Text>New</Text>
          </Button>
        </View>

        <View className="relative px-5">
          <Input
            accessibilityLabel="Search exercises"
            autoCapitalize="none"
            autoCorrect={false}
            className="h-11 pr-16"
            onChangeText={setQuery}
            placeholder="Search exercises"
            returnKeyType="search"
            value={query}
          />
          {query ? (
            <Pressable
              accessibilityLabel="Clear search"
              accessibilityRole="button"
              className="absolute bottom-0 right-5 top-0 min-w-11 items-center justify-center px-3"
              onPress={() => setQuery('')}>
              <Text variant="small" className="text-muted-foreground">
                Clear
              </Text>
            </Pressable>
          ) : null}
        </View>

        {library.muscleGroups.length > 0 ? (
          <MuscleGroupFilter
            muscleGroups={library.muscleGroups}
            selectedId={muscleGroupId}
            onChange={setMuscleGroupId}
          />
        ) : null}
      </View>

      <LibraryBody
        library={library}
        query={query}
        onCreate={createExercise}
        onOpen={openExercise}
      />
    </SafeAreaView>
  );
}

type LibraryBodyProps = {
  library: ReturnType<typeof useExerciseLibrary>;
  query: string;
  onCreate: () => void;
  onOpen: (id: string) => void;
};

function LibraryBody({ library, query, onCreate, onOpen }: LibraryBodyProps) {
  if (library.isPending) return <LoadingView label="Loading exercises…" />;

  if (library.isError) {
    return <ErrorView message="Couldn't load the exercises." onRetry={library.refetch} />;
  }

  if (library.totalCount === 0) {
    return (
      <EmptyView
        className="flex-1"
        message="No exercises yet."
        actionLabel="Create an exercise"
        onAction={onCreate}
      />
    );
  }

  if (library.matchCount === 0) {
    const name = query.trim();
    return (
      <EmptyView
        className="flex-1"
        message={name ? `No exercises match “${name}”.` : 'No exercises in this muscle group.'}
        actionLabel={name ? `Create “${name}”` : 'Create an exercise'}
        actionAccessibilityLabel={name ? `Create ${name}` : 'Create an exercise'}
        onAction={onCreate}
      />
    );
  }

  return (
    <SectionList
      sections={library.sections}
      keyExtractor={(item) => item.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="pb-8"
      stickySectionHeadersEnabled={false}
      onRefresh={library.refetch}
      refreshing={library.isRefetching}
      renderSectionHeader={({ section }) => (
        <Text
          accessibilityRole="header"
          className="bg-background px-5 pb-2 pt-5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {section.title}
        </Text>
      )}
      renderItem={({ item }) => (
        <ExerciseListItem
          exercise={item}
          muscleGroupName={library.muscleGroupNames.get(item.muscle_group_id)}
          onPress={onOpen}
        />
      )}
      ListFooterComponent={
        <Button
          variant="ghost"
          className="mx-5 mt-4 min-h-11"
          accessibilityLabel="Archived exercises"
          onPress={() => router.push('/exercises/archived')}>
          <Text>Archived exercises</Text>
        </Button>
      }
    />
  );
}
