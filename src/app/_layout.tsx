import { PortalHost } from '@rn-primitives/portal';
import { ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { colorScheme, useColorScheme } from 'nativewind';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { NAV_THEME } from '@/lib/theme';

import '../global.css';

SplashScreen.preventAutoHideAsync();
colorScheme.set('dark');

export default function TabLayout() {
  const { colorScheme: currentColorScheme } = useColorScheme();
  const theme = currentColorScheme === 'light' ? 'light' : 'dark';

  return (
    <ThemeProvider value={NAV_THEME[theme]}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <AnimatedSplashOverlay />
      <AppTabs />
      <PortalHost />
    </ThemeProvider>
  );
}
