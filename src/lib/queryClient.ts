import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import Constants from 'expo-constants';
import * as Network from 'expo-network';
import { AppState, Platform, type AppStateStatus } from 'react-native';

// Installs globalThis.localStorage (also done by @/lib/supabase; importing twice is fine).
import 'expo-sqlite/localStorage/install';

/** How long cached server data is kept on the device (and in memory) for offline use. */
const CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      // Must be at least the persisted maxAge, or restored queries are dropped right away.
      gcTime: CACHE_MAX_AGE,
    },
  },
});

/**
 * The query cache is saved to the device (SPEC 3.10), so the program, the
 * exercises and history open offline after a restart. It uses the expo-sqlite
 * localStorage that `@/lib/supabase` installs. `queryClient.clear()` on sign-out
 * also empties the saved copy.
 */
function createPersistOptions(): Omit<PersistQueryClientOptions, 'queryClient'> | null {
  const storage = typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  if (!storage) return null;

  return {
    persister: createSyncStoragePersister({ storage, key: 'gymlog:query-cache' }),
    maxAge: CACHE_MAX_AGE,
    // A new app version may change the shape of cached data.
    buster: Constants.expoConfig?.version ?? 'dev',
  };
}

export const persistOptions = createPersistOptions();

// Refetch stale queries when the app returns to the foreground.
// On web, TanStack Query already listens to `visibilitychange`.
if (Platform.OS !== 'web') {
  focusManager.setEventListener((handleFocus) => {
    const subscription = AppState.addEventListener('change', (status: AppStateStatus) => {
      handleFocus(status === 'active');
    });

    return () => subscription.remove();
  });
}

// Pause queries/mutations while offline and resume them when connectivity returns.
onlineManager.setEventListener((setOnline) => {
  const subscription = Network.addNetworkStateListener((state) => {
    setOnline(state.isConnected !== false);
  });

  return () => subscription.remove();
});
