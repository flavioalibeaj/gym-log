import { Pressable, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { durationLabel, sessionDateLabel, setsLabel } from '@/features/dashboard/format';
import type { WorkoutListEntry } from '@/features/history/api';

export function workoutDetails(workout: WorkoutListEntry) {
  return [
    durationLabel(workout.startedAt, workout.endedAt),
    setsLabel(workout.setCount),
    workout.skippedCount > 0 ? `${workout.skippedCount} skipped` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** One workout in the history list. */
export function WorkoutListItem({
  workout,
  today,
  pending,
  onPress,
}: {
  workout: WorkoutListEntry;
  today: string;
  /** Still on this device, not synced yet. */
  pending: boolean;
  onPress: (id: string) => void;
}) {
  const date = sessionDateLabel(workout.startedAt, today);
  const program = [
    workout.programName,
    workout.programWeek === null ? null : `Week ${workout.programWeek}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${workout.dayName}, ${date}`}
      onPress={() => onPress(workout.id)}
      className="min-h-11 gap-1 border-b border-border px-5 py-3 active:bg-accent">
      <View className="flex-row items-center justify-between gap-3">
        <Text className="flex-1 font-semibold">{workout.dayName}</Text>
        <Text variant="muted">{date}</Text>
      </View>
      {program ? <Text variant="muted">{program}</Text> : null}
      <View className="flex-row items-center gap-2">
        <Text variant="muted" className="flex-1">
          {workoutDetails(workout)}
        </Text>
        {pending ? (
          <Badge variant="outline">
            <Text>Not synced</Text>
          </Badge>
        ) : null}
      </View>
    </Pressable>
  );
}
