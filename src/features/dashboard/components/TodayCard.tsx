import { View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { resumeWorkout, startWorkout } from '@/features/dashboard/format';
import type { InProgressWorkout } from '@/features/dashboard/hooks/useInProgressWorkout';
import { useSkipDay } from '@/features/dashboard/queries';
import type { MissedDay, TodayWorkout } from '@/features/dashboard/today';
import type { PlanDay } from '@/features/programs/api';
import { InlineError } from '@/components/state-views';
import { errorMessage } from '@/features/programs/errors';
import { parseIsoDate, setsForWeek, setsRepsLabel, WEEKDAY_NAMES } from '@/features/programs/schedule';

type TodayCardProps = {
  today: TodayWorkout;
  week: number;
  inProgress: InProgressWorkout | null;
};

/** Today's workout (or rest day) with the start / resume button. */
export function TodayCard({ today, week, inProgress }: TodayCardProps) {
  return (
    <Card className="gap-4 py-4">
      <CardHeader className="gap-1 px-4">
        <Text variant="muted">Today</Text>
        <TodayTitle today={today} />
      </CardHeader>
      <CardContent className="gap-3 px-4">
        <TodayBody today={today} week={week} />
        <StartButton today={today} week={week} inProgress={inProgress} />
      </CardContent>
    </Card>
  );
}

function StartButton({ today, week, inProgress }: TodayCardProps) {
  if (inProgress) {
    return (
      <Button
        className="min-h-11"
        accessibilityLabel={`Resume workout ${inProgress.dayName}`}
        onPress={() => resumeWorkout(inProgress.id)}>
        <Text>Resume workout</Text>
      </Button>
    );
  }
  if (today.kind !== 'workout' || today.done) return null;
  return (
    <Button
      className="min-h-11"
      accessibilityLabel={`Start workout ${today.day.name}`}
      onPress={() => startWorkout(today.day.id, week)}>
      <Text>Start workout</Text>
    </Button>
  );
}

function TodayTitle({ today }: { today: TodayWorkout }) {
  if (today.kind === 'rest') return <CardTitle>Rest day</CardTitle>;
  if (today.kind === 'no_days') return <CardTitle>Nothing scheduled</CardTitle>;
  return (
    <View className="flex-row flex-wrap items-center gap-2">
      <CardTitle className="shrink">{today.day.name}</CardTitle>
      {today.done ? (
        <Badge variant="secondary">
          <Text>Done</Text>
        </Badge>
      ) : null}
    </View>
  );
}

function TodayBody({ today, week }: { today: TodayWorkout; week: number }) {
  if (today.kind === 'rest') {
    return <Text variant="muted">No workout scheduled for today. Enjoy the rest.</Text>;
  }
  if (today.kind === 'no_days') {
    return (
      <Text variant="muted">
        Your program has no days with a weekday. Set them up in Program → Schedule.
      </Text>
    );
  }
  return (
    <View className="gap-2">
      {today.doneTodayName ? (
        <Text variant="muted">You did {today.doneTodayName} today. Up next:</Text>
      ) : null}
      <DayExercises day={today.day} week={week} />
    </View>
  );
}

/** The day's exercises with this week's planned sets. */
export function DayExercises({ day, week }: { day: PlanDay; week: number }) {
  if (day.exercises.length === 0) return <Text variant="muted">No exercises in this day yet.</Text>;
  return (
    <View className="gap-1">
      {day.exercises.map((slot) => (
        <View key={slot.id} className="flex-row items-baseline justify-between gap-3">
          <Text className="shrink">{slot.exerciseName}</Text>
          <Text variant="muted">
            {setsRepsLabel(setsForWeek(slot, week), slot.repMin, slot.repMax)}
          </Text>
        </View>
      ))}
    </View>
  );
}

type MissedDaysProps = {
  programId: string;
  week: number;
  missed: MissedDay[];
  /** A workout in progress has to be ended before another one starts. */
  canStart: boolean;
};

/** "You missed Pull A on Tuesday" with Do it now / Skip, per missed day. */
export function MissedDays({ programId, week, missed, canStart }: MissedDaysProps) {
  const skip = useSkipDay(programId);
  if (missed.length === 0) return null;

  return (
    <View className="gap-3">
      <InlineError
        message={skip.isError ? errorMessage(skip.error, 'Unable to skip the day. Try again.') : null}
      />
      {missed.map(({ day, date }) => {
        const weekday = WEEKDAY_NAMES[parseIsoDate(date).getDay()];
        const skipping = skip.isPending && skip.variables.dayId === day.id;
        return (
          <Card key={day.id} className="gap-3 border-primary/40 py-4">
            <CardContent className="gap-3 px-4">
              <Text>
                You missed <Text className="font-semibold">{day.name}</Text> on {weekday}.
              </Text>
              <View className="flex-row gap-3">
                {canStart ? (
                  <Button
                    variant="outline"
                    className="min-h-11 flex-1"
                    accessibilityLabel={`Do ${day.name} now`}
                    disabled={skip.isPending}
                    onPress={() => startWorkout(day.id, week)}>
                    <Text>Do it now</Text>
                  </Button>
                ) : null}
                <LoadingButton
                  variant="ghost"
                  className="min-h-11 flex-1"
                  accessibilityLabel={`Skip ${day.name}`}
                  isLoading={skipping}
                  loadingText="Skipping…"
                  disabled={skip.isPending && !skipping}
                  onPress={() => skip.mutate({ dayId: day.id, week })}>
                  <Text>Skip</Text>
                </LoadingButton>
              </View>
            </CardContent>
          </Card>
        );
      })}
    </View>
  );
}
