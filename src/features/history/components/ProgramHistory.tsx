import { FlatList, Pressable, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import type { ProgramHistoryEntry } from '@/features/history/api';
import { useProgramHistory } from '@/features/history/queries';
import { ErrorView, LoadingView } from '@/features/programs/components/StateViews';
import { formatDate, weeksLabel } from '@/features/programs/schedule';

const STATUS_LABELS: Record<ProgramHistoryEntry['status'], string> = {
  active: 'Active',
  saved: 'Saved',
  completed: 'Finished',
};

const STATUS_ORDER: Record<ProgramHistoryEntry['status'], number> = {
  active: 0,
  completed: 1,
  saved: 2,
};

function workoutsLabel(count: number) {
  return count === 1 ? '1 workout' : `${count} workouts`;
}

/** All programs (active, finished, saved) with dates and their number of workouts (SPEC 3.9). */
export function ProgramHistory({ onOpen }: { onOpen: (programId: string) => void }) {
  const history = useProgramHistory();

  if (history.isPending) return <LoadingView label="Loading your programs…" />;
  if (history.isError || !history.programs) {
    return <ErrorView message="Couldn't load your programs." onRetry={() => void history.refetch()} />;
  }

  const programs = history.programs
    .slice()
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="pb-8"
      data={programs}
      keyExtractor={(item) => item.id}
      onRefresh={() => void history.refetch()}
      refreshing={history.isRefetching}
      ListEmptyComponent={
        <Text variant="muted" className="px-5 py-12 text-center">
          No programs yet. Start one from the Program tab.
        </Text>
      }
      renderItem={({ item }) => <ProgramRow program={item} onOpen={onOpen} />}
    />
  );
}

function ProgramRow({
  program,
  onOpen,
}: {
  program: ProgramHistoryEntry;
  onOpen: (programId: string) => void;
}) {
  const dates =
    program.status === 'saved' || !program.start_date
      ? `Saved copy · ${weeksLabel(program.total_weeks)}`
      : `Started ${formatDate(program.start_date)} · ${weeksLabel(program.total_weeks)}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${program.name}, ${workoutsLabel(program.workoutCount)}`}
      accessibilityHint="Shows the workouts of this program"
      onPress={() => onOpen(program.id)}
      className="min-h-11 gap-1 border-b border-border px-5 py-3 active:bg-accent">
      <View className="flex-row items-center gap-2">
        <Text className="flex-1 font-semibold">{program.name}</Text>
        <Badge variant={program.status === 'active' ? 'default' : 'outline'}>
          <Text>{STATUS_LABELS[program.status]}</Text>
        </Badge>
      </View>
      <Text variant="muted">{dates}</Text>
      <Text variant="muted">{workoutsLabel(program.workoutCount)}</Text>
    </Pressable>
  );
}
