import { router, useLocalSearchParams } from 'expo-router';

import { EMPTY_EXERCISE_FORM, ExerciseForm } from '@/features/exercises/components/ExerciseForm';
import { useCreateExercise } from '@/features/exercises/queries';
import { newExerciseNameParamSchema } from '@/features/exercises/schemas';

export default function NewExerciseScreen() {
  const params = useLocalSearchParams<{ name?: string }>();
  const create = useCreateExercise();

  return (
    <ExerciseForm
      defaultValues={{ ...EMPTY_EXERCISE_FORM, name: newExerciseNameParamSchema.parse(params.name) }}
      submitLabel="Create exercise"
      submittingLabel="Creating…"
      fallbackError="Unable to create the exercise. Try again."
      onSubmit={async (values) => {
        const exercise = await create.mutateAsync(values);
        router.replace({ pathname: '/exercises/[id]', params: { id: exercise.id } });
      }}
    />
  );
}
