import { useLocalSearchParams } from 'expo-router';

import { ExercisePicker } from '@/features/programs/components/ExercisePicker';
import { NotFoundView } from '@/features/programs/components/StateViews';
import { pickExerciseParamsSchema } from '@/features/programs/schemas';

export default function PickExerciseScreen() {
  const params = pickExerciseParamsSchema.safeParse(useLocalSearchParams());
  if (!params.success) return <NotFoundView message="This day doesn't exist anymore." />;
  return <ExercisePicker params={params.data} />;
}
