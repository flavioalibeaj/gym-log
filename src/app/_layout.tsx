import { PortalHost } from '@rn-primitives/portal';
import { ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { colorScheme } from 'nativewind';
import { useEffect } from 'react';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { NAV_THEME } from '@/lib/theme';
import { verifySupabaseConnection } from '@/services/supabase/verify-connection';

import '../global.css';

SplashScreen.preventAutoHideAsync();

if (process.env.EXPO_OS !== 'web' || typeof window !== 'undefined') {
  colorScheme.set('dark');
}

export default function TabLayout() {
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
    <ThemeProvider value={NAV_THEME[theme]}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <AnimatedSplashOverlay />
      <AppTabs />
      <PortalHost />
    </ThemeProvider>
  );
}
