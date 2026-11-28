import { router } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { ProgramsServiceError } from '@/features/programs/api';

export function LoadingView({ label }: { label: string }) {
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-background">
      <ActivityIndicator />
      <Text variant="muted">{label}</Text>
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-background px-8">
      <Text className="text-center">{message}</Text>
      <Button variant="outline" className="min-h-11" accessibilityLabel="Try again" onPress={onRetry}>
        <Text>Try again</Text>
      </Button>
    </View>
  );
}

export function NotFoundView({ message }: { message: string }) {
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-background px-8">
      <Text className="text-center">{message}</Text>
      <Button
        variant="outline"
        className="min-h-11"
        accessibilityLabel="Go back"
        onPress={() => router.back()}>
        <Text>Go back</Text>
      </Button>
    </View>
  );
}

/** A friendly message for a failed mutation. */
export function errorMessage(error: unknown, fallback: string) {
  return error instanceof ProgramsServiceError ? error.message : fallback;
}

export function InlineError({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <View className="rounded-md border border-destructive/40 bg-destructive/10 p-3">
      <Text className="text-sm text-destructive" accessibilityLiveRegion="polite">
        {message}
      </Text>
    </View>
  );
}
