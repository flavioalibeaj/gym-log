import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useExercises } from '@/features/exercises/queries';
import { ErrorView, LoadingView, NotFoundView } from '@/features/programs/components/StateViews';
import { useActiveProgram } from '@/features/programs/queries';
import { startWorkout } from '@/features/workout/actions';
import { useLastTime } from '@/features/workout/queries';
import { useInProgressStored } from '@/features/workout/store';

type StartWorkoutProps = { dayId: string; week: number };

/**
 * `/workout/new?dayId&week`: copies the program day into a new workout on the
 * device, then replaces itself with `/workout/<id>`. Works offline from the
 * cached program. If a workout is already in progress, it opens that one.
 */
export function StartWorkout({ dayId, week }: StartWorkoutProps) {
  const { user } = useAuth();
  const active = useActiveProgram();
  const exercises = useExercises();
  const program = active.data ?? null;
  const last = useLastTime(program?.id ?? null);
  const lastTime = last.lastTime;
  const inProgress = useInProgressStored();
  const started = useRef(false);

  const day = program?.days.find((item) => item.id === dayId) ?? null;
  // Wait for data that's on its way, but never for the network while offline.
  const programOffline = active.isPending && active.fetchStatus === 'paused';
  const waiting =
    (active.isPending && !programOffline) || exercises.fetchStatus === 'fetching' || last.isFetching;

  useEffect(() => {
    if (started.current || !user) return;

    if (inProgress) {
      started.current = true;
      router.replace({ pathname: '/workout/[id]', params: { id: inProgress.workout.id } });
      return;
    }
    if (waiting || !program || !day) return;

    started.current = true;
    const workout = startWorkout({
      userId: user.id,
      programId: program.id,
      day,
      week,
      exercises: exercises.data ?? [],
      lastTime,
    });
    router.replace({ pathname: '/workout/[id]', params: { id: workout.id } });
  }, [user, inProgress, waiting, program, day, week, exercises.data, lastTime]);

  if (inProgress) return <LoadingView label="Opening your workout…" />;
  if (programOffline) {
    return (
      <ErrorView
        message="You’re offline and your program isn’t saved on this phone yet. Connect once, then try again."
        onRetry={() => void active.refetch()}
      />
    );
  }
  if (active.isError && !program) {
    return <ErrorView message="Couldn’t load your program." onRetry={() => void active.refetch()} />;
  }
  if (!waiting && (!program || !day)) {
    return <NotFoundView message="This workout day isn’t in your program anymore." />;
  }
  return <LoadingView label="Starting your workout…" />;
}
