import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WorkoutHistory } from '@/features/history/components/WorkoutHistory';
import { programFilterParamSchema } from '@/features/history/schemas';
import { toIsoDate } from '@/features/programs/schedule';

export default function HistoryScreen() {
  const params = useLocalSearchParams<{ programId?: string }>();
  const programId = programFilterParamSchema.parse(params.programId ?? null);

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'left', 'right']}>
      <WorkoutHistory
        programId={programId}
        today={toIsoDate(new Date())}
        onFilter={(id) => router.setParams({ programId: id ?? '' })}
      />
    </SafeAreaView>
  );
}
