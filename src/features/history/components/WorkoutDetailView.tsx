import { Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useExercises } from '@/features/exercises/queries';
import { formatDate, setsRepsLabel, toIsoDate } from '@/features/programs/schedule';
import type { HistoryExercise, WorkoutDetail } from '@/features/history/api';
import { SetLines } from '@/features/history/components/SetLines';
import { workoutDetails } from '@/features/history/components/WorkoutListItem';
import { useWorkoutDetail } from '@/features/history/queries';
import { ErrorView, LoadingView, NotFoundView } from '@/features/programs/components/StateViews';
import { useProfile } from '@/features/profile/queries';
import { formatClock } from '@/features/workout/format';
import type { WeightUnit } from '@/features/workout/units';

/** Every exercise, set and note of one workout, plus skipped and swapped exercises (SPEC 3.9). */
export function WorkoutDetailScreen({ id }: { id: string }) {
  const detail = useWorkoutDetail(id);
  const workout = detail.localDetail ?? detail.data;

  if (workout) return <WorkoutDetailView workout={workout} />;
  if (detail.isPending && detail.fetchStatus === 'paused') {
    return <NotFoundView message="You're offline. This workout opens once you're back online." />;
  }
  if (detail.isPending) return <LoadingView label="Loading workout…" />;
  if (detail.isError) {
    return <ErrorView message="Couldn't load this workout." onRetry={() => void detail.refetch()} />;
  }
  return <NotFoundView message="This workout doesn't exist anymore." />;
}

export function WorkoutDetailView({ workout }: { workout: WorkoutDetail }) {
  const { unit } = useProfile();
  const exercises = useExercises();
  const names = new Map((exercises.data ?? []).map((exercise) => [exercise.id, exercise.name]));

  const when = `${formatDate(toIsoDate(new Date(workout.startedAt)))} · ${formatClock(workout.startedAt)}`;
  const program = [
    workout.programName,
    workout.programWeek === null ? null : `Week ${workout.programWeek}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="mx-auto w-full max-w-xl gap-4 px-5 pb-12 pt-5">
      <Stack.Screen options={{ title: workout.dayName }} />
      {/* The day name is the header title, so it isn't repeated here. */}
      <View className="gap-1">
        <Text variant="muted">{when}</Text>
        {program ? <Text variant="muted">{program}</Text> : null}
        <Text variant="muted">{workoutDetails(workout)}</Text>
      </View>

      {workout.exercises.map((exercise) => (
        <ExerciseCard
          key={exercise.id}
          exercise={exercise}
          unit={unit}
          swappedFromName={
            exercise.swappedFromExerciseId
              ? (exercise.swappedFromName ?? names.get(exercise.swappedFromExerciseId) ?? null)
              : null
          }
        />
      ))}
    </ScrollView>
  );
}

function ExerciseCard({
  exercise,
  unit,
  swappedFromName,
}: {
  exercise: HistoryExercise;
  unit: WeightUnit;
  swappedFromName: string | null;
}) {
  const skipped = exercise.status === 'skipped';
  const planned =
    exercise.plannedSets !== null && exercise.repMin !== null && exercise.repMax !== null
      ? `Planned ${setsRepsLabel(exercise.plannedSets, exercise.repMin, exercise.repMax)}`
      : null;

  return (
    <Card className="gap-3 py-4">
      <CardHeader className="gap-1 px-4">
        <View className="flex-row items-center gap-2">
          <CardTitle className="flex-1">{exercise.exerciseName}</CardTitle>
          {skipped ? (
            <Badge variant="secondary">
              <Text>Skipped</Text>
            </Badge>
          ) : null}
        </View>
        {exercise.swappedFromExerciseId ? (
          <Text variant="muted">
            {swappedFromName ? `Swapped from ${swappedFromName}` : 'Swapped'}
          </Text>
        ) : null}
        {planned ? <Text variant="muted">{planned}</Text> : null}
      </CardHeader>
      {exercise.sets.length > 0 ? (
        <CardContent className="px-4">
          <SetLines sets={exercise.sets} trackingType={exercise.trackingType} unit={unit} />
        </CardContent>
      ) : null}
    </Card>
  );
}
