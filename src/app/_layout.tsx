import { PortalHost } from '@rn-primitives/portal';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { colorScheme } from 'nativewind';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { AuthProvider } from '@/features/auth/providers/AuthProvider';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { queryClient } from '@/lib/queryClient';
import { NAV_THEME } from '@/lib/theme';
import { verifySupabaseConnection } from '@/lib/verify-supabase-connection';

import '../global.css';

SplashScreen.preventAutoHideAsync();

if (process.env.EXPO_OS !== 'web' || typeof window !== 'undefined') {
  colorScheme.set('dark');
}

function RootNavigator() {
  const { isAuthenticated, isLoading, isPasswordRecovery } = useAuth();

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
        <Stack.Screen name="workout/[id]" options={{ presentation: 'fullScreenModal' }} />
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

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={NAV_THEME[theme]}>
        <AuthProvider>
          <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
          <AnimatedSplashOverlay />
          <RootNavigator />
          <PortalHost />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
