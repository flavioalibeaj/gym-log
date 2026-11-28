import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NotFoundView } from '@/features/programs/components/StateViews';
import { ActiveWorkout } from '@/features/workout/components/ActiveWorkout';
import { StartWorkout } from '@/features/workout/components/StartWorkout';
import { workoutParamsSchema } from '@/features/workout/schemas';

/**
 * Active workout (full screen, outside the tabs).
 * `id=new&dayId=…&week=…` starts one; any other id opens a workout on the device.
 */
export default function WorkoutScreen() {
  const params = workoutParamsSchema.safeParse(useLocalSearchParams());

  return (
    <SafeAreaView className="flex-1 bg-background">
      {!params.success ? (
        <NotFoundView message="This workout doesn’t exist." />
      ) : 'dayId' in params.data ? (
        <StartWorkout dayId={params.data.dayId} week={params.data.week} />
      ) : (
        <ActiveWorkout workoutId={params.data.id} />
      )}
    </SafeAreaView>
  );
}
