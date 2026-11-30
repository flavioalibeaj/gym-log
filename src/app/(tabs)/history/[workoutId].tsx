import { useLocalSearchParams } from 'expo-router';

import { WorkoutDetailScreen } from '@/features/history/components/WorkoutDetailView';
import { workoutIdParamSchema } from '@/features/history/schemas';
import { NotFoundView } from '@/features/programs/components/StateViews';

export default function WorkoutDetailRoute() {
  const params = useLocalSearchParams<{ workoutId: string }>();
  const id = workoutIdParamSchema.safeParse(params.workoutId);

  if (!id.success) return <NotFoundView message="This workout doesn't exist anymore." />;
  return <WorkoutDetailScreen id={id.data} />;
}
