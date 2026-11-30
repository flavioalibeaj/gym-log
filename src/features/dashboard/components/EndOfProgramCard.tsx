import { router } from 'expo-router';
import { Alert, View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { useFinishProgram } from '@/features/dashboard/queries';
import type { Program } from '@/features/programs/api';
import { InlineError } from '@/components/state-views';
import { errorMessage } from '@/features/programs/errors';
import { useSetTotalWeeks } from '@/features/programs/queries';
import { EXTEND_CHOICES, extendWeeks, weeksLabel } from '@/features/programs/schedule';
import { MAX_WEEKS } from '@/features/programs/schemas';

/** The last week is over: Extend, Finish, or Start a new program. */
export function EndOfProgramCard({ program }: { program: Program }) {
  const extend = useSetTotalWeeks(program.id);
  const finish = useFinishProgram();
  const canExtend = program.total_weeks < MAX_WEEKS;
  const busy = extend.isPending || finish.isPending;

  const confirmFinish = () =>
    Alert.alert(
      'Finish program?',
      `“${program.name}” is marked completed. You can find it under Saved copies and activate it again later.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Finish', onPress: () => finish.mutate(program.id) },
      ]
    );

  let error: string | null = null;
  if (extend.isError) error = errorMessage(extend.error, 'Unable to extend the program. Try again.');
  else if (finish.isError) error = errorMessage(finish.error, 'Unable to finish the program. Try again.');

  return (
    <Card className="gap-4 border-primary/40 py-4">
      <CardHeader className="gap-1 px-4">
        <CardTitle>Program complete</CardTitle>
        <Text variant="muted">
          You finished all {weeksLabel(program.total_weeks)} of {program.name}. What’s next?
        </Text>
      </CardHeader>
      <CardContent className="gap-4 px-4">
        <InlineError message={error} />
        {canExtend ? (
          <View className="gap-2">
            <Text variant="small">Extend</Text>
            <View className="flex-row flex-wrap gap-2">
              {EXTEND_CHOICES.map((weeks) => (
                <Chip
                  key={weeks}
                  label={`+${weeks}`}
                  accessibilityLabel={`Extend by ${weeksLabel(weeks)}`}
                  selected={false}
                  disabled={busy}
                  onPress={() => extend.mutate(extendWeeks(program.total_weeks, weeks))}
                />
              ))}
            </View>
          </View>
        ) : null}
        <LoadingButton
          variant="outline"
          className="min-h-11"
          accessibilityLabel="Finish program"
          isLoading={finish.isPending}
          loadingText="Finishing…"
          disabled={extend.isPending}
          onPress={confirmFinish}>
          <Text>Finish</Text>
        </LoadingButton>
        <Button
          className="min-h-11"
          accessibilityLabel="Start a new program"
          disabled={busy}
          onPress={() => router.push('/program/splits')}>
          <Text>Start a new program</Text>
        </Button>
      </CardContent>
    </Card>
  );
}
