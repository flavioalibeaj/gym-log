import { useQuery } from '@tanstack/react-query';
import { colorScheme } from 'nativewind';
import { useEffect } from 'react';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { profileQuery } from '@/features/profile/queries';

/** Web without a window (static rendering) has no appearance to change. */
const canSetScheme = process.env.EXPO_OS !== 'web' || typeof window !== 'undefined';

/**
 * Applies the Theme setting (SPEC 3.2): light, dark or the system's. Signed
 * out, or before the profile has loaded, the app follows the system. The
 * profile is cached on the device, so a restart shows the chosen theme offline.
 */
export function ThemeSync() {
  const { isAuthenticated } = useAuth();
  const { data } = useQuery({ ...profileQuery(), enabled: isAuthenticated });
  const theme = isAuthenticated ? (data?.theme ?? 'system') : 'system';

  useEffect(() => {
    if (canSetScheme) colorScheme.set(theme);
  }, [theme]);

  return null;
}
