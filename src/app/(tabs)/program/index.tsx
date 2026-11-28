import { router } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { ProgramView } from '@/features/programs/components/ProgramView';
import { ErrorView, LoadingView } from '@/features/programs/components/StateViews';
import { useActiveProgram, usePrograms } from '@/features/programs/queries';

export default function ProgramScreen() {
  const active = useActiveProgram();

  let body: React.ReactNode;
  if (active.isPending) {
    body = <LoadingView label="Loading your program…" />;
  } else if (active.isError) {
    body = <ErrorView message="Couldn't load your program." onRetry={() => void active.refetch()} />;
  } else if (active.data) {
    body = <ProgramView program={active.data} />;
  } else {
    body = <NoActiveProgram />;
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'left', 'right']}>
      {body}
    </SafeAreaView>
  );
}

function NoActiveProgram() {
  const programs = usePrograms();
  const hasSaved = programs.data?.some((program) => program.status !== 'active') ?? false;

  return (
    <View className="flex-1 items-center justify-center gap-4 px-8">
      <Text variant="h3" className="text-center">
        No active program
      </Text>
      <Text variant="muted" className="text-center">
        Choose a split to start your program. You can change everything about your copy later.
      </Text>
      <Button
        className="min-h-11"
        accessibilityLabel="Choose a split"
        onPress={() => router.push('/program/splits')}>
        <Text>Choose a split</Text>
      </Button>
      {hasSaved ? (
        <Button
          variant="outline"
          className="min-h-11"
          accessibilityLabel="Saved copies"
          onPress={() => router.push('/program/saved')}>
          <Text>Saved copies</Text>
        </Button>
      ) : null}
    </View>
  );
}
