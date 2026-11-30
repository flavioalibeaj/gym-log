import { router } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, FlatList, ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { WorkoutListItem } from '@/features/history/components/WorkoutListItem';
import { useProgramHistory, useWorkoutHistory } from '@/features/history/queries';
import { ErrorView, LoadingView } from '@/features/programs/components/StateViews';
import { usePendingWorkouts } from '@/features/workout/store';

function openWorkout(id: string) {
  router.push({ pathname: '/history/[workoutId]', params: { workoutId: id } });
}

/** Completed workouts by date, filterable by program (SPEC 3.9). */
export function WorkoutHistory({
  programId,
  today,
  onFilter,
}: {
  programId: string | null;
  today: string;
  onFilter: (programId: string | null) => void;
}) {
  const history = useWorkoutHistory({ programId });
  const pending = usePendingWorkouts();
  const pendingIds = useMemo(() => new Set(pending.map((entry) => entry.workout.id)), [pending]);
  const { workouts } = history;

  const header = (
    <View className="gap-3 pb-2 pt-4">
      <View className="flex-row items-center justify-between gap-3 px-5">
        <Text variant="h3">History</Text>
        <Button
          variant="outline"
          size="sm"
          className="min-h-11"
          accessibilityLabel="Programs"
          onPress={() => router.push('/history/programs')}>
          <Text>Programs</Text>
        </Button>
      </View>
      <ProgramFilter programId={programId} onFilter={onFilter} />
    </View>
  );

  let empty: React.ReactNode;
  if (history.isPending && history.fetchStatus === 'paused') {
    empty = (
      <Message text="You're offline. Your workouts show up here once you're back online." />
    );
  } else if (history.isPending) {
    empty = <LoadingView label="Loading your workouts…" />;
  } else if (history.isError) {
    empty = (
      <ErrorView message="Couldn't load your workouts." onRetry={() => void history.refetch()} />
    );
  } else {
    empty = (
      <Message
        text={
          programId
            ? 'No workouts in this program yet.'
            : 'No workouts logged yet. Finished workouts show up here.'
        }
      />
    );
  }

  return (
    <FlatList
      className="flex-1 bg-background"
      contentContainerClassName="grow pb-8"
      data={workouts}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={header}
      ListEmptyComponent={<View className="flex-1">{empty}</View>}
      renderItem={({ item }) => (
        <WorkoutListItem
          workout={item}
          today={today}
          pending={pendingIds.has(item.id)}
          onPress={openWorkout}
        />
      )}
      onRefresh={() => void history.refetch()}
      refreshing={history.isRefetching && !history.isFetchingNextPage}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (history.hasNextPage && !history.isFetchingNextPage && !history.isError) {
          void history.fetchNextPage();
        }
      }}
      ListFooterComponent={
        history.isFetchingNextPage ? (
          <ActivityIndicator className="py-4" accessibilityLabel="Loading more workouts" />
        ) : history.isFetchNextPageError ? (
          <View className="items-center gap-2 py-4">
            <Text variant="muted">Couldn&apos;t load more workouts.</Text>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11"
              accessibilityLabel="Load more workouts"
              onPress={() => void history.fetchNextPage()}>
              <Text>Try again</Text>
            </Button>
          </View>
        ) : undefined
      }
    />
  );
}

function Message({ text }: { text: string }) {
  return (
    <View className="flex-1 items-center justify-center px-8 py-12">
      <Text variant="muted" className="text-center">
        {text}
      </Text>
    </View>
  );
}

/** "All" plus every program that has workouts (and the selected one). */
function ProgramFilter({
  programId,
  onFilter,
}: {
  programId: string | null;
  onFilter: (programId: string | null) => void;
}) {
  const { programs } = useProgramHistory();
  const choices = (programs ?? []).filter(
    (program) => program.workoutCount > 0 || program.id === programId
  );
  if (choices.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="gap-2 px-5">
      <Chip
        label="All"
        selected={programId === null}
        accessibilityLabel="Show all workouts"
        onPress={() => onFilter(null)}
      />
      {choices.map((program) => (
        <Chip
          key={program.id}
          label={program.name}
          selected={program.id === programId}
          accessibilityLabel={`Show workouts of ${program.name}`}
          onPress={() => onFilter(program.id)}
        />
      ))}
    </ScrollView>
  );
}
