import { PortalHost } from '@rn-primitives/portal';
import { QueryClientProvider } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { AuthProvider } from '@/features/auth/providers/AuthProvider';
import { ThemeSync } from '@/features/profile/components/ThemeSync';
import { WorkoutSyncProvider } from '@/features/workout/providers/WorkoutSyncProvider';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { persistOptions, queryClient } from '@/lib/queryClient';
import { NAV_THEME } from '@/lib/theme';
import { verifySupabaseConnection } from '@/lib/verify-supabase-connection';

import '../global.css';

SplashScreen.preventAutoHideAsync();

export { AppErrorBoundary as ErrorBoundary } from '@/components/app-error-boundary';

function RootNavigator() {
  const { isAuthenticated, isLoading, isPasswordRecovery } = useAuth();

  // Keep the native splash up while the session is restored, so the app opens straight
  // on the right screen. After 3s show the "Restoring" screen instead of a stuck splash.
  useEffect(() => {
    const hide = () => void SplashScreen.hideAsync().catch(() => undefined);
    if (!isLoading) {
      hide();
      return;
    }
    const timeout = setTimeout(hide, 3000);
    return () => clearTimeout(timeout);
  }, [isLoading]);

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background">
        <ActivityIndicator />
        <Text variant="muted">Restoring your session…</Text>
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!isAuthenticated || isPasswordRecovery} redirectTo="/">
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected
        guard={isAuthenticated && !isPasswordRecovery}
        redirectTo={isPasswordRecovery ? '/reset-password' : '/login'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="workout/[id]"
          options={{ presentation: 'fullScreenModal', gestureEnabled: false }}
        />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const currentColorScheme = useColorScheme();
  const theme = currentColorScheme === 'light' ? 'light' : 'dark';

  useEffect(() => {
    if (!__DEV__) return;

    void verifySupabaseConnection().then((result) => {
      const log = result.ok ? console.info : console.warn;
      log(`[Supabase] ${result.message}`);
    });
  }, []);

  const content = (
    <ThemeProvider value={NAV_THEME[theme]}>
      <AuthProvider>
        <ThemeSync />
        <WorkoutSyncProvider>
          <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
          <RootNavigator />
          <PortalHost />
        </WorkoutSyncProvider>
      </AuthProvider>
    </ThemeProvider>
  );

  // No device storage (e.g. web without localStorage): keep the cache in memory only.
  if (!persistOptions) {
    return <QueryClientProvider client={queryClient}>{content}</QueryClientProvider>;
  }
  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
      {content}
    </PersistQueryClientProvider>
  );
}
