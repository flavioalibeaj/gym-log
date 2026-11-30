import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import type { Exercise } from '@/features/exercises/api';
import { useExerciseNotes } from '@/features/exercises/queries';
import { useProfile } from '@/features/profile/queries';
import { InlineError, NotFoundView } from '@/components/state-views';
import { errorMessage } from '@/features/programs/errors';
import { useSwapPlanExercise } from '@/features/programs/queries';
import { workoutActions } from '@/features/workout/actions';
import { EndWorkoutSheet } from '@/features/workout/components/EndWorkoutSheet';
import { ExerciseCard } from '@/features/workout/components/ExerciseCard';
import { RestTimerBar } from '@/features/workout/components/RestTimerBar';
import { SetNoteSheet } from '@/features/workout/components/SetNoteSheet';
import { SwapExerciseSheet } from '@/features/workout/components/SwapExerciseSheet';
import { SyncStatus } from '@/features/workout/components/SyncStatus';
import { formatClock, formatElapsed } from '@/features/workout/format';
import { useNow } from '@/features/workout/hooks/useNow';
import { useWorkoutKeepAwake } from '@/features/workout/hooks/useWorkoutKeepAwake';
import { useWorkoutSync } from '@/features/workout/providers/WorkoutSyncProvider';
import { useLastTime } from '@/features/workout/queries';
import { FORGOT_TO_END_MS, type LocalExercise, type LocalWorkout } from '@/features/workout/schemas';
import { completedSets, lastSetCompletedAt } from '@/features/workout/session';
import { useStoredWorkout } from '@/features/workout/store';

/** Leaves the full-screen workout, back to where it was opened from. */
export function closeWorkout() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** The active workout screen (SPEC 3.8). Everything is read from and written to the device. */
export function ActiveWorkout({ workoutId }: { workoutId: string }) {
  const entry = useStoredWorkout(workoutId);

  if (!entry || entry.workout.status !== 'in_progress') {
    return <NotFoundView message="This workout isn’t in progress on this phone anymore." />;
  }
  return <WorkoutContent workout={entry.workout} />;
}

type NoteTarget = { exercise: LocalExercise; setId: string };

function WorkoutContent({ workout }: { workout: LocalWorkout }) {
  const profile = useProfile();
  // Once a minute is enough for the 4-hour check; the timers tick on their own.
  const now = useNow(60_000);
  const notes = useExerciseNotes();
  const { lastTime } = useLastTime(workout.programId);
  const { syncNow } = useWorkoutSync();
  const swapInProgram = useSwapPlanExercise({ kind: 'program', planId: workout.programId ?? '' });

  const [swapping, setSwapping] = useState<LocalExercise | null>(null);
  const [noteTarget, setNoteTarget] = useState<NoteTarget | null>(null);
  const [ending, setEnding] = useState<string | null>(null);
  const [stillGoing, setStillGoing] = useState(false);

  useWorkoutKeepAwake(profile.keep_awake);

  const actions = useMemo(
    () => workoutActions(workout.id, profile.timer_alert),
    [workout.id, profile.timer_alert]
  );

  const elapsed = now - Date.parse(workout.startedAt);
  const forgotToEnd = !stillGoing && elapsed > FORGOT_TO_END_MS;
  const lastSetAt = lastSetCompletedAt(workout);

  const chooseSwap = (exercise: LocalExercise, replacement: Exercise) => {
    setSwapping(null);
    const logged = completedSets(exercise).length;
    const apply = (permanent: boolean) => {
      actions.swap(exercise.id, replacement, lastTime[replacement.id]);
      if (permanent && exercise.programExerciseId) {
        swapInProgram.mutate({ slotId: exercise.programExerciseId, exerciseId: replacement.id });
      }
    };
    const buttons: Parameters<typeof Alert.alert>[2] = [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Just today', onPress: () => apply(false) },
    ];
    if (exercise.programExerciseId && workout.programId) {
      buttons.push({ text: 'Make permanent', onPress: () => apply(true) });
    }
    Alert.alert(
      `Swap to ${replacement.name}?`,
      [
        logged > 0
          ? `Your ${logged === 1 ? 'logged set' : `${logged} logged sets`} of ${exercise.exerciseName} will be removed.`
          : null,
        '“Make permanent” also changes your program.',
      ]
        .filter(Boolean)
        .join(' '),
      buttons
    );
  };

  const confirmEnd = (endedAt: string) => {
    actions.end(endedAt);
    setEnding(null);
    void syncNow();
    closeWorkout();
  };

  const discard = () => {
    actions.discard();
    setEnding(null);
    closeWorkout();
  };

  const noteSet = noteTarget?.exercise.sets.find((set) => set.id === noteTarget.setId);

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View className="flex-row items-center gap-3 border-b border-border px-4 pb-3 pt-2">
        <Button
          variant="ghost"
          size="sm"
          className="min-h-11"
          accessibilityLabel="Minimize workout"
          accessibilityHint="The workout keeps running. Resume it from the dashboard."
          onPress={closeWorkout}>
          <Text>Minimize</Text>
        </Button>
        <View className="flex-1 items-center">
          <Text className="font-semibold" numberOfLines={1}>
            {workout.dayName}
          </Text>
          <ElapsedTime startedAt={workout.startedAt} week={workout.programWeek} />
        </View>
        <Button
          size="sm"
          className="min-h-11"
          accessibilityLabel="End workout"
          onPress={() => setEnding(new Date().toISOString())}>
          <Text>End</Text>
        </Button>
      </View>

      {workout.rest ? (
        <RestTimerBar
          rest={workout.rest}
          onAdjust={(delta) => actions.adjustRest(delta)}
          onSkip={() => actions.skipRest()}
        />
      ) : null}

      <FlatList
        data={workout.exercises}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="mx-auto w-full max-w-xl gap-4 px-3 pb-12 pt-4"
        ListHeaderComponent={
          <View className="gap-3">
            <SyncStatus />
            <InlineError
              message={
                swapInProgram.isError
                  ? `The swap is in today’s workout, but your program didn’t change. ${errorMessage(
                      swapInProgram.error,
                      'Try again from the program screen.'
                    )}`
                  : null
              }
            />
            {forgotToEnd ? (
              <ForgotToEndCard
                startedAt={workout.startedAt}
                lastSetAt={lastSetAt}
                onStillGoing={() => setStillGoing(true)}
                onEndAt={(endedAt) => setEnding(endedAt)}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={<Text variant="muted">This day has no exercises.</Text>}
        renderItem={({ item }) => (
          <ExerciseCard
            exercise={item}
            lastTime={lastTime[item.exerciseId]}
            note={notes.data?.[item.exerciseId]}
            profile={profile}
            actions={actions}
            untickableSetId={workout.rest?.setId ?? null}
            onSwap={setSwapping}
            onEditNote={(exercise, setId) => setNoteTarget({ exercise, setId })}
          />
        )}
        ListFooterComponent={
          <Button
            className="mt-2 min-h-11"
            accessibilityLabel="End workout and see the summary"
            onPress={() => setEnding(new Date().toISOString())}>
            <Text>End workout</Text>
          </Button>
        }
      />

      {swapping ? (
        <SwapExerciseSheet
          exercise={swapping}
          onClose={() => setSwapping(null)}
          onChoose={(replacement) => chooseSwap(swapping, replacement)}
        />
      ) : null}
      {noteTarget && noteSet ? (
        <SetNoteSheet
          title={`Note · ${noteTarget.exercise.exerciseName} set ${noteSet.setNumber}`}
          note={noteSet.note}
          onClose={() => setNoteTarget(null)}
          onSave={(note) => actions.updateSet(noteTarget.exercise.id, noteSet.id, { note })}
        />
      ) : null}
      {ending ? (
        <EndWorkoutSheet
          workout={workout}
          endedAt={ending}
          onConfirm={confirmEnd}
          onDiscard={discard}
          onClose={() => setEnding(null)}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

/** The workout timer, from the stored start time (SPEC 3.8). */
function ElapsedTime({ startedAt, week }: { startedAt: string; week: number | null }) {
  const elapsed = useNow(1000) - Date.parse(startedAt);
  return (
    <Text
      variant="muted"
      accessibilityRole="timer"
      accessibilityLabel={`Workout time ${formatElapsed(elapsed)}`}>
      {week ? `Week ${week} · ` : ''}
      {formatElapsed(elapsed)}
    </Text>
  );
}

type ForgotToEndCardProps = {
  startedAt: string;
  lastSetAt: string | null;
  onStillGoing: () => void;
  onEndAt: (endedAt: string) => void;
};

/** After 4 hours: "Did you forget to end it?" with a choice of end time (SPEC 3.8). */
function ForgotToEndCard({ startedAt, lastSetAt, onStillGoing, onEndAt }: ForgotToEndCardProps) {
  return (
    <Card className="gap-3 border-primary/40 py-4">
      <CardContent className="gap-3 px-4">
        <Text className="font-semibold">Did you forget to end this workout?</Text>
        <Text variant="muted">It started at {formatClock(startedAt)}, more than 4 hours ago.</Text>
        {lastSetAt ? (
          <Button
            className="min-h-11"
            accessibilityLabel={`End at the last set, ${formatClock(lastSetAt)}`}
            onPress={() => onEndAt(lastSetAt)}>
            <Text>End at last set ({formatClock(lastSetAt)})</Text>
          </Button>
        ) : null}
        <View className="flex-row gap-3">
          <Button
            variant="outline"
            className="min-h-11 flex-1"
            accessibilityLabel="End now"
            onPress={() => onEndAt(new Date().toISOString())}>
            <Text>End now</Text>
          </Button>
          <Button
            variant="ghost"
            className="min-h-11 flex-1"
            accessibilityLabel="I'm still going"
            onPress={onStillGoing}>
            <Text>I’m still going</Text>
          </Button>
        </View>
      </CardContent>
    </Card>
  );
}
