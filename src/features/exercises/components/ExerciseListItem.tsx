import { Pressable, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import type { Exercise } from '@/features/exercises/api';
import { equipmentLabel } from '@/features/exercises/labels';

type ExerciseListItemProps = {
  exercise: Exercise;
  muscleGroupName?: string;
  onPress: (exerciseId: string) => void;
};

export function ExerciseListItem({ exercise, muscleGroupName, onPress }: ExerciseListItemProps) {
  const isCustom = exercise.user_id !== null;
  const subtitle = [muscleGroupName, equipmentLabel(exercise.equipment)]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isCustom ? `${exercise.name}, custom exercise` : exercise.name}
      accessibilityHint="Opens the exercise"
      className="min-h-14 flex-row items-center gap-3 border-b border-border px-5 py-3 active:bg-accent"
      onPress={() => onPress(exercise.id)}>
      <View className="flex-1 gap-1">
        <Text className="font-medium">{exercise.name}</Text>
        {subtitle ? <Text variant="muted">{subtitle}</Text> : null}
      </View>
      {isCustom ? (
        <Badge variant="secondary">
          <Text>Custom</Text>
        </Badge>
      ) : null}
    </Pressable>
  );
}
