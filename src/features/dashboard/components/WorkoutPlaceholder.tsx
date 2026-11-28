import { ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { DayExercises } from '@/features/dashboard/components/TodayCard';
import { useActiveProgram } from '@/features/programs/queries';

type WorkoutPlaceholderProps = {
  dayId: string | null;
  week: number;
  onClose: () => void;
};

/**
 * Stand-in for the active workout screen until phase 6. Shows what would be
 * logged, so the dashboard's Start / Do it now buttons can be checked.
 */
export function WorkoutPlaceholder({ dayId, week, onClose }: WorkoutPlaceholderProps) {
  const active = useActiveProgram();
  const day = active.data?.days.find((item) => item.id === dayId) ?? null;

  return (
    <ScrollView contentContainerClassName="mx-auto w-full max-w-xl gap-5 px-5 pb-12 pt-6">
      <View className="gap-1">
        <Text variant="muted">Week {week}</Text>
        <Text variant="h3">{day?.name ?? 'Workout'}</Text>
      </View>
      {day ? (
        <Card className="py-4">
          <CardContent className="px-4">
            <DayExercises day={day} week={week} />
          </CardContent>
        </Card>
      ) : null}
      <Text variant="muted">
        Logging workouts comes in the next update. Nothing was saved.
      </Text>
      <Button className="min-h-11" accessibilityLabel="Close workout" onPress={onClose}>
        <Text>Close</Text>
      </Button>
    </ScrollView>
  );
}
