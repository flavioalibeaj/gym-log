import { Alert, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { resumeWorkout } from '@/features/dashboard/format';
import type { InProgressWorkout } from '@/features/dashboard/hooks/useInProgressWorkout';
import { discardWorkout } from '@/features/workout/actions';
import { formatClock } from '@/features/workout/format';

/** "Workout in progress" with Resume / Discard (SPEC 3.8), shown when the app opens. */
export function ResumeBanner({ workout }: { workout: InProgressWorkout }) {
  const confirmDiscard = () =>
    Alert.alert('Discard workout?', `Everything you logged in ${workout.dayName} is deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => discardWorkout(workout.id) },
    ]);

  return (
    <Card className="gap-3 border-primary py-4">
      <CardContent className="gap-3 px-4">
        <View className="gap-1">
          <Text className="font-semibold">Workout in progress</Text>
          <Text variant="muted">
            {workout.dayName} · started {formatClock(workout.startedAt)}
          </Text>
        </View>
        <View className="flex-row gap-3">
          <Button
            className="min-h-11 flex-1"
            accessibilityLabel={`Resume ${workout.dayName}`}
            onPress={() => resumeWorkout(workout.id)}>
            <Text>Resume</Text>
          </Button>
          <Button
            variant="outline"
            className="min-h-11 flex-1"
            accessibilityLabel={`Discard ${workout.dayName}`}
            onPress={confirmDiscard}>
            <Text>Discard</Text>
          </Button>
        </View>
      </CardContent>
    </Card>
  );
}
