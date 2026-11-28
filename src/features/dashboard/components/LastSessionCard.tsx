import { ActivityIndicator } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { durationLabel, sessionDateLabel, setsLabel } from '@/features/dashboard/format';
import { useLastSession } from '@/features/dashboard/queries';

/** Date, day name, duration and number of sets of the last completed workout. */
export function LastSessionCard({ today }: { today: string }) {
  const last = useLastSession();

  let body: React.ReactNode;
  if (last.isPending) {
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
  } else if (!last.data) {
    body = <Text variant="muted">No workouts logged yet. Your first one shows up here.</Text>;
  } else {
    const session = last.data;
    const details = [
      sessionDateLabel(session.startedAt, today),
      durationLabel(session.startedAt, session.endedAt),
      setsLabel(session.setCount),
    ]
      .filter(Boolean)
      .join(' · ');
    body = (
      <>
        <Text className="font-semibold">{session.dayName}</Text>
        <Text variant="muted">{details}</Text>
      </>
    );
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
