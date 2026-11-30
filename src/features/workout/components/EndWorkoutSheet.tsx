import { Alert, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { durationLabel } from '@/features/dashboard/format';
import { Sheet } from '@/features/workout/components/Sheet';
import { formatClock } from '@/features/workout/format';
import type { LocalWorkout } from '@/features/workout/schemas';
import { workoutSummary } from '@/features/workout/session';

type EndWorkoutSheetProps = {
  workout: LocalWorkout;
  /** When the workout ends: now, or e.g. the last set after "forgot to end". */
  endedAt: string;
  onConfirm: (endedAt: string) => void;
  onDiscard: () => void;
  onClose: () => void;
};

/** The summary before ending (SPEC 3.8): duration, sets, exercises, skipped. */
export function EndWorkoutSheet({
  workout,
  endedAt,
  onConfirm,
  onDiscard,
  onClose,
}: EndWorkoutSheetProps) {
  const summary = workoutSummary(workout, endedAt);
  const duration = durationLabel(workout.startedAt, endedAt) ?? '0 min';

  const confirmDiscard = () =>
    Alert.alert('Discard workout?', 'Everything you logged in this workout is deleted.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: onDiscard },
    ]);

  return (
    <Sheet visible title="End workout" onClose={onClose}>
      <View className="flex-row flex-wrap gap-3">
        <Stat label="Duration" value={duration} />
        <Stat label="Sets" value={String(summary.sets)} />
        <Stat label="Exercises" value={String(summary.exercises)} />
        <Stat label="Skipped" value={String(summary.skipped)} />
      </View>
      <Text variant="muted">
        Ends at {formatClock(endedAt)}. Exercises without a completed set are saved as skipped.
      </Text>
      <Button
        className="min-h-11"
        accessibilityLabel="Save workout"
        onPress={() => onConfirm(endedAt)}>
        <Text>Save workout</Text>
      </Button>
      <View className="flex-row gap-3">
        <Button
          variant="outline"
          className="min-h-11 flex-1"
          accessibilityLabel="Keep going"
          onPress={onClose}>
          <Text>Keep going</Text>
        </Button>
        <Button
          variant="ghost"
          className="min-h-11 flex-1"
          accessibilityLabel="Discard workout"
          onPress={confirmDiscard}>
          <Text className="text-destructive">Discard</Text>
        </Button>
      </View>
    </Sheet>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View
      className="min-w-[40%] flex-1 rounded-lg bg-muted px-3 py-2"
      accessible
      accessibilityLabel={`${label}: ${value}`}>
      <Text variant="muted" className="text-sm">
        {label}
      </Text>
      <Text className="text-lg font-semibold">{value}</Text>
    </View>
  );
}
