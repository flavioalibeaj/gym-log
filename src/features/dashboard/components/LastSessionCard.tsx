import { ActivityIndicator } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import type { LastSession } from '@/features/dashboard/api';
import { durationLabel, sessionDateLabel, setsLabel } from '@/features/dashboard/format';
import { mergeLastSession } from '@/features/dashboard/local';
import { useLastSession } from '@/features/dashboard/queries';
import { useLocalCompletedWorkouts } from '@/features/workout/store';

/** Date, day name, duration and number of sets of the last completed workout. */
export function LastSessionCard({ today }: { today: string }) {
  const last = useLastSession();
  const local = useLocalCompletedWorkouts();
  // A workout logged on this phone shows right away, even offline.
  const session = mergeLastSession(last.data ?? null, local);

  let body: React.ReactNode;
  if (session && (last.isPending || last.isError)) {
    body = <SessionDetails session={session} today={today} />;
  } else if (last.isPending) {
    body = <ActivityIndicator accessibilityLabel="Loading your last session" />;
  } else if (last.isError) {
    body = (
      <>
        <Text variant="muted">Couldn’t load your last session.</Text>
        <Button
          variant="outline"
          size="sm"
          className="min-h-11 self-start"
          accessibilityLabel="Retry loading last session"
          onPress={() => void last.refetch()}>
          <Text>Try again</Text>
        </Button>
      </>
    );
  } else if (!session) {
    body = <Text variant="muted">No workouts logged yet. Your first one shows up here.</Text>;
  } else {
    body = <SessionDetails session={session} today={today} />;
  }

  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle>Last session</CardTitle>
      </CardHeader>
      <CardContent className="gap-1 px-4">{body}</CardContent>
    </Card>
  );
}

function SessionDetails({ session, today }: { session: LastSession; today: string }) {
  const details = [
    sessionDateLabel(session.startedAt, today),
    durationLabel(session.startedAt, session.endedAt),
    setsLabel(session.setCount),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      <Text className="font-semibold">{session.dayName}</Text>
      <Text variant="muted">{details}</Text>
    </>
  );
}
