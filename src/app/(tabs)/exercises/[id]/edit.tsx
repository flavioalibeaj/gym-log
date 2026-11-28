import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { ExerciseForm } from '@/features/exercises/components/ExerciseForm';
import { useExercise, useUpdateExercise } from '@/features/exercises/queries';
import { equipmentSchema, exerciseIdParamSchema } from '@/features/exercises/schemas';

export default function EditExerciseScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = exerciseIdParamSchema.safeParse(params.id);

  if (!id.success) return <Message text="This exercise doesn't exist anymore." />;
  return <EditExercise id={id.data} />;
}

function Message({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-background px-8">
      <Text className="text-center">{text}</Text>
      {onRetry ? (
        <Button variant="outline" accessibilityLabel="Try again" onPress={onRetry}>
          <Text>Try again</Text>
        </Button>
      ) : (
        <Button variant="outline" accessibilityLabel="Go back" onPress={() => router.back()}>
          <Text>Go back</Text>
        </Button>
      )}
    </View>
  );
}

function EditExercise({ id }: { id: string }) {
  const exercise = useExercise(id);
  const update = useUpdateExercise();

  if (exercise.isPending) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator />
      </View>
    );
  }
  if (exercise.isError) {
    return <Message text="Couldn't load this exercise." onRetry={() => void exercise.refetch()} />;
  }

  const data = exercise.data;
  if (!data) return <Message text="This exercise doesn't exist anymore." />;
  if (data.user_id === null) return <Message text="Premade exercises can't be edited." />;
  if (data.archived_at) return <Message text="Archived exercises can't be edited." />;

  const equipment = equipmentSchema.safeParse(data.equipment);

  return (
    <ExerciseForm
      defaultValues={{
        name: data.name,
        muscleGroupId: data.muscle_group_id,
        equipment: equipment.success ? equipment.data : null,
        trackingType: data.tracking_type,
      }}
      submitLabel="Save changes"
      submittingLabel="Saving…"
      fallbackError="Unable to save the exercise. Try again."
      onSubmit={async (values) => {
        await update.mutateAsync({ id, input: values });
        router.back();
      }}
    />
  );
}
