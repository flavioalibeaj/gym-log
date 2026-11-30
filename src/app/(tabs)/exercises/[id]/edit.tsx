import { router, useLocalSearchParams } from 'expo-router';

import { ErrorView, LoadingView, NotFoundView } from '@/components/state-views';
import { ExerciseForm } from '@/features/exercises/components/ExerciseForm';
import { useExercise, useUpdateExercise } from '@/features/exercises/queries';
import { equipmentSchema, exerciseIdParamSchema } from '@/features/exercises/schemas';

export default function EditExerciseScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = exerciseIdParamSchema.safeParse(params.id);

  if (!id.success) return <NotFoundView message="This exercise doesn't exist anymore." />;
  return <EditExercise id={id.data} />;
}

function EditExercise({ id }: { id: string }) {
  const exercise = useExercise(id);
  const update = useUpdateExercise();

  if (exercise.isPending) return <LoadingView label="Loading exercise…" />;
  if (exercise.isError) {
    return (
      <ErrorView message="Couldn't load this exercise." onRetry={() => void exercise.refetch()} />
    );
  }

  const data = exercise.data;
  if (!data) return <NotFoundView message="This exercise doesn't exist anymore." />;
  if (data.user_id === null) return <NotFoundView message="Premade exercises can't be edited." />;
  if (data.archived_at) return <NotFoundView message="Archived exercises can't be edited." />;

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
