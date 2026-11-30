import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

/**
 * Shown by Expo Router when a screen throws while rendering, instead of a blank or red screen.
 * Workouts in progress live in SQLite, so "Try again" never loses logged sets.
 */
export function AppErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    // The error may happen before the root layout hides the splash screen.
    void SplashScreen.hideAsync().catch(() => undefined);
    if (__DEV__) console.warn('[ErrorBoundary]', error);
  }, [error]);

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 items-center justify-center gap-4 px-8">
        <Text variant="h3" className="text-center">
          Something went wrong
        </Text>
        <Text variant="muted" className="text-center">
          This screen hit an unexpected problem. Your logged workouts are safe on this phone.
        </Text>
        <Button accessibilityLabel="Try again" onPress={() => void retry()}>
          <Text>Try again</Text>
        </Button>
        {__DEV__ ? (
          <ScrollView className="max-h-48 w-full rounded-md border border-border p-3">
            <Text className="font-mono text-xs text-muted-foreground">
              {error.stack ?? error.message}
            </Text>
          </ScrollView>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
