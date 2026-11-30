import { router } from 'expo-router';
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { AuthServiceError } from '@/features/auth/api';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSignOut } from '@/features/auth/queries';
import { EndOfProgramCard } from '@/features/dashboard/components/EndOfProgramCard';
import { LastSessionCard } from '@/features/dashboard/components/LastSessionCard';
import { ResumeBanner } from '@/features/dashboard/components/ResumeBanner';
import { DayExercises, MissedDays, TodayCard } from '@/features/dashboard/components/TodayCard';
import { useInProgressWorkout } from '@/features/dashboard/hooks/useInProgressWorkout';
import { useTodayPlan } from '@/features/dashboard/hooks/useTodayPlan';
import type { DashboardPlan } from '@/features/dashboard/today';
import type { Program } from '@/features/programs/api';
import { ErrorView, LoadingView } from '@/features/programs/components/StateViews';
import { useActiveProgram } from '@/features/programs/queries';
import { formatDate } from '@/features/programs/schedule';
import { SyncStatus, unsyncedLabel } from '@/features/workout/components/SyncStatus';
import { usePendingWorkouts } from '@/features/workout/store';

/** The Home tab. `today` is the local date (YYYY-MM-DD), passed in so tests can pin it. */
export function Dashboard({ today }: { today: string }) {
  const active = useActiveProgram();
  const inProgress = useInProgressWorkout();

  if (active.isPending) return <LoadingView label="Loading your program…" />;
  if (active.isError) {
    return <ErrorView message="Couldn't load your program." onRetry={() => void active.refetch()} />;
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="mx-auto w-full max-w-xl gap-5 px-5 pb-12 pt-6">
      <View className="gap-1">
        <Text variant="muted">{formatDate(today)}</Text>
        <Text variant="h3">{active.data ? active.data.name : 'Gym Log'}</Text>
      </View>
      <SyncStatus />
      {inProgress ? <ResumeBanner workout={inProgress} /> : null}
      {active.data ? <ProgramSection program={active.data} today={today} /> : <NoProgramCard />}
      <LastSessionCard today={today} />
      <AccountFooter />
    </ScrollView>
  );
}

function ProgramSection({ program, today }: { program: Program; today: string }) {
  const result = useTodayPlan(program, today);
  const inProgress = useInProgressWorkout();

  if (result.status === 'pending') {
    return (
      <View className="items-center py-6">
        <ActivityIndicator accessibilityLabel="Loading today's workout" />
      </View>
    );
  }
  if (result.status === 'error') {
    return (
      <Card className="gap-3 py-4">
        <CardContent className="gap-3 px-4">
          <Text>Couldn’t load today’s workout.</Text>
          <Button
            variant="outline"
            className="min-h-11 self-start"
            accessibilityLabel="Try again"
            onPress={result.retry}>
            <Text>Try again</Text>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { plan } = result;
  return (
    <View className="gap-5">
      <ProgramProgress plan={plan} />
      {plan.kind === 'ended' ? <EndOfProgramCard program={program} /> : null}
      {plan.kind === 'not_started' ? <NotStartedCard plan={plan} /> : null}
      {plan.kind === 'active' ? (
        <>
          <MissedDays
            programId={program.id}
            week={plan.week}
            missed={plan.missed}
            canStart={!inProgress}
          />
          <TodayCard today={plan.today} week={plan.week} inProgress={inProgress} />
        </>
      ) : null}
    </View>
  );
}

/** "Week 3 of 8" with a progress bar. */
function ProgramProgress({ plan }: { plan: DashboardPlan }) {
  let label: string;
  let done: number;
  if (plan.kind === 'not_started') {
    label = `Starts ${formatDate(plan.startDate)} · ${plan.totalWeeks} weeks`;
    done = 0;
  } else if (plan.kind === 'ended') {
    label = `All ${plan.totalWeeks} weeks done`;
    done = 1;
  } else {
    label = `Week ${plan.week} of ${plan.totalWeeks}`;
    done = (plan.week - 1) / plan.totalWeeks;
  }

  return (
    <View className="gap-2">
      <Text className="font-semibold">{label}</Text>
      <View
        className="h-2 overflow-hidden rounded-full bg-muted"
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(done * 100) }}>
        {/* Width is a computed value, which Tailwind classes can't express. */}
        <View className="h-full rounded-full bg-primary" style={{ width: `${done * 100}%` }} />
      </View>
    </View>
  );
}

function NotStartedCard({ plan }: { plan: Extract<DashboardPlan, { kind: 'not_started' }> }) {
  return (
    <Card className="gap-4 py-4">
      <CardHeader className="gap-1 px-4">
        <Text variant="muted">First workout · {formatDate(plan.startDate)}</Text>
        <CardTitle>{plan.firstDay?.name ?? 'Your program starts soon'}</CardTitle>
      </CardHeader>
      {plan.firstDay ? (
        <CardContent className="px-4">
          <DayExercises day={plan.firstDay} week={1} />
        </CardContent>
      ) : null}
    </Card>
  );
}

function NoProgramCard() {
  return (
    <Card className="gap-4 py-4">
      <CardHeader className="gap-1 px-4">
        <CardTitle>No active program</CardTitle>
        <Text variant="muted">
          Choose a split to start your program. You’ll see today’s workout here.
        </Text>
      </CardHeader>
      <CardContent className="px-4">
        <Button
          className="min-h-11"
          accessibilityLabel="Choose a split"
          onPress={() => router.push('/program/splits')}>
          <Text>Choose a split</Text>
        </Button>
      </CardContent>
    </Card>
  );
}

/** Settings arrive in phase 8; until then sign out lives here. */
function AccountFooter() {
  const { user } = useAuth();
  const signOut = useSignOut();
  const pending = usePendingWorkouts();
  const inProgress = useInProgressWorkout();

  // Workouts stay on this phone for this account, so warn before signing out.
  const confirmSignOut = () => {
    const waiting = [
      pending.length > 0 ? `${unsyncedLabel(pending.length)} yet.` : null,
      inProgress ? `${inProgress.dayName} is still in progress.` : null,
    ].filter(Boolean);
    if (waiting.length === 0) {
      signOut.mutate();
      return;
    }
    Alert.alert(
      'Sign out?',
      `${waiting.join(' ')} It stays on this phone and continues when you sign in again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => signOut.mutate() },
      ]
    );
  };

  let signOutError: string | null = null;
  if (signOut.isError) {
    signOutError =
      signOut.error instanceof AuthServiceError
        ? signOut.error.message
        : 'Unable to sign out. Try again.';
  }

  return (
    <View className="gap-3 border-t border-border pt-5">
      <Text variant="muted">Signed in as {user?.email ?? 'authenticated user'}</Text>
      {signOutError ? <Text className="text-sm text-destructive">{signOutError}</Text> : null}
      <LoadingButton
        accessibilityLabel="Sign out"
        variant="outline"
        className="min-h-11"
        isLoading={signOut.isPending}
        loadingText="Signing out…"
        onPress={confirmSignOut}>
        <Text>Sign out</Text>
      </LoadingButton>
    </View>
  );
}
