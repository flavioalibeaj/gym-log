import { Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import type { PlanExercise } from '@/features/programs/api';
import { progressionLabel, restLabel, setsRepsLabel } from '@/features/programs/schedule';

export function PlanExerciseSummary({ slot }: { slot: PlanExercise }) {
  return (
    <View className="flex-1 gap-0.5">
      <Text className="font-medium">{slot.exerciseName}</Text>
      <Text variant="muted">
        {setsRepsLabel(slot.sets, slot.repMin, slot.repMax)} · rest {restLabel(slot.restSeconds)}
      </Text>
      {slot.setProgression ? (
        <Text variant="muted" className="text-xs">
          {progressionLabel(slot.setProgression)}
        </Text>
      ) : null}
    </View>
  );
}

type EditableRowProps = {
  slot: PlanExercise;
  isFirst: boolean;
  isLast: boolean;
  disabled: boolean;
  onEdit: (slot: PlanExercise) => void;
  onMove: (slot: PlanExercise, direction: -1 | 1) => void;
  onSwap: (slot: PlanExercise) => void;
  onRemove: (slot: PlanExercise) => void;
};

/** One exercise in the day editor: tap to edit, buttons to move, swap, remove. */
export function EditablePlanExerciseRow({
  slot,
  isFirst,
  isLast,
  disabled,
  onEdit,
  onMove,
  onSwap,
  onRemove,
}: EditableRowProps) {
  return (
    <View className="gap-2 border-b border-border px-5 py-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Edit ${slot.exerciseName}`}
        accessibilityHint="Change sets, reps, rest and set progression"
        className="min-h-11 flex-row items-center active:opacity-70"
        onPress={() => onEdit(slot)}>
        <PlanExerciseSummary slot={slot} />
      </Pressable>
      <View className="flex-row flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          className="min-h-11 min-w-11"
          accessibilityLabel={`Move ${slot.exerciseName} up`}
          disabled={disabled || isFirst}
          onPress={() => onMove(slot, -1)}>
          <Text>↑</Text>
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="min-h-11 min-w-11"
          accessibilityLabel={`Move ${slot.exerciseName} down`}
          disabled={disabled || isLast}
          onPress={() => onMove(slot, 1)}>
          <Text>↓</Text>
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="min-h-11"
          accessibilityLabel={`Swap ${slot.exerciseName}`}
          disabled={disabled}
          onPress={() => onSwap(slot)}>
          <Text>Swap</Text>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="min-h-11"
          accessibilityLabel={`Remove ${slot.exerciseName}`}
          disabled={disabled}
          onPress={() => onRemove(slot)}>
          <Text className="text-destructive">Remove</Text>
        </Button>
      </View>
    </View>
  );
}
