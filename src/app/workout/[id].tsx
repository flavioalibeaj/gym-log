import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WorkoutPlaceholder } from '@/features/dashboard/components/WorkoutPlaceholder';

/** Active workout (full screen, outside the tabs). Logging arrives in phase 6. */
export default function WorkoutScreen() {
  const { dayId, week } = useLocalSearchParams<{ id: string; dayId?: string; week?: string }>();

  return (
    <SafeAreaView className="flex-1 bg-background">
      <WorkoutPlaceholder
        dayId={dayId ?? null}
        week={Number(week) || 1}
        onClose={() => router.back()}
      />
    </SafeAreaView>
  );
}
