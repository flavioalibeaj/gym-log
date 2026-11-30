import { View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import type { Profile } from '@/features/profile/api';
import { restLabel, setsRepsLabel } from '@/features/programs/schedule';
import type { WorkoutActions } from '@/features/workout/actions';
import { SetColumnsHeader, SetRow } from '@/features/workout/components/SetRow';
import { formatSets } from '@/features/workout/format';
import type { LocalExercise } from '@/features/workout/schemas';
import { isSetOpen, type LastTime } from '@/features/workout/session';

type ExerciseCardProps = {
  exercise: LocalExercise;
  lastTime: LastTime | undefined;
  note: string | undefined;
  profile: Profile;
  actions: WorkoutActions;
  /** The set whose rest is running, the only one that can be un-ticked. */
  untickableSetId: string | null;
  onSwap: (exercise: LocalExercise) => void;
  onEditNote: (exercise: LocalExercise, setId: string) => void;
};

/** One exercise of the active workout (SPEC 3.8). */
export function ExerciseCard({
  exercise,
  lastTime,
  note,
  profile,
  actions,
  untickableSetId,
  onSwap,
  onEditNote,
}: ExerciseCardProps) {
  const skipped = exercise.status === 'skipped';
  const name = exercise.exerciseName;

  return (
    <Card className="gap-3 py-4">
      <CardHeader className="gap-1 px-4">
        <View className="flex-row flex-wrap items-center gap-2">
          <CardTitle className="shrink">{name}</CardTitle>
          {exercise.swappedFromExerciseId ? (
            <Badge variant="secondary">
              <Text>Swapped</Text>
            </Badge>
          ) : null}
          {skipped ? (
            <Badge variant="outline">
              <Text>Skipped</Text>
            </Badge>
          ) : null}
        </View>
        <Text variant="muted">
          {setsRepsLabel(exercise.plannedSets, exercise.repMin, exercise.repMax)} · rest{' '}
          {restLabel(exercise.restSeconds)}
        </Text>
        {note ? (
          <Text className="text-sm italic" accessibilityLabel={`Your note: ${note}`}>
            {note}
          </Text>
        ) : null}
        <Text variant="muted" className="text-sm">
          {lastTime
            ? `Last time: ${formatSets(lastTime.sets, exercise.trackingType, profile.unit)}`
            : 'First time in this program'}
        </Text>
      </CardHeader>

      <CardContent className="gap-2 px-2">
        {skipped ? null : (
          <>
            {exercise.sets.length > 0 ? (
              <SetColumnsHeader trackingType={exercise.trackingType} unit={profile.unit} />
            ) : null}
            {exercise.sets.map((set) => (
              <SetRow
                key={set.id}
                set={set}
                exerciseName={name}
                trackingType={exercise.trackingType}
                profile={profile}
                onChange={(patch) => actions.updateSet(exercise.id, set.id, patch)}
                onToggleComplete={() => actions.toggleSet(exercise.id, set.id)}
                canUntick={set.id === untickableSetId}
                locked={!isSetOpen(exercise, set.id)}
                onEditNote={() => onEditNote(exercise, set.id)}
              />
            ))}
            <View className="flex-row gap-2 px-2">
              <Button
                variant="outline"
                size="sm"
                className="min-h-11 flex-1"
                accessibilityLabel={`Add a set to ${name}`}
                onPress={() => actions.addSet(exercise.id)}>
                <Text>+ Set</Text>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11 flex-1"
                accessibilityLabel={`Remove the last set of ${name}`}
                disabled={exercise.sets.length === 0}
                onPress={() => actions.removeSet(exercise.id)}>
                <Text>− Set</Text>
              </Button>
            </View>
          </>
        )}
        <View className="flex-row gap-2 px-2">
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11 flex-1"
            accessibilityLabel={`Swap ${name}`}
            onPress={() => onSwap(exercise)}>
            <Text>Swap</Text>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11 flex-1"
            accessibilityLabel={skipped ? `Unskip ${name}` : `Skip ${name}`}
            onPress={() => actions.setSkipped(exercise.id, !skipped)}>
            <Text>{skipped ? 'Unskip' : 'Skip'}</Text>
          </Button>
        </View>
      </CardContent>
    </Card>
  );
}
