import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { LoadingButton } from '@/components/loading-button';
import { Text } from '@/components/ui/text';
import { useWorkoutSync } from '@/features/workout/providers/WorkoutSyncProvider';
import { usePendingWorkouts } from '@/features/workout/store';
import { cn } from '@/lib/utils';

export function useIsOnline() {
  return useSyncExternalStore(
    (listener) => onlineManager.subscribe(listener),
    () => onlineManager.isOnline(),
    () => true
  );
}

/** "1 workout not synced", "2 workouts not synced". */
export function unsyncedLabel(count: number) {
  return count === 1 ? '1 workout not synced' : `${count} workouts not synced`;
}

/**
 * The offline indicator and the unsynced-workouts count (SPEC 3.10). Hidden
 * when online with nothing waiting.
 */
export function SyncStatus({ className }: { className?: string }) {
  const online = useIsOnline();
  const pending = usePendingWorkouts();
  const { syncNow, isSyncing } = useWorkoutSync();

  const failed = pending.filter((entry) => entry.syncError !== null).length;
  if (online && pending.length === 0) return null;

  return (
    <View
      className={cn('flex-row flex-wrap items-center gap-2', className)}
      accessibilityLiveRegion="polite">
      {!online ? (
        <Badge variant="destructive" accessibilityLabel="You're offline">
          <Text>Offline</Text>
        </Badge>
      ) : null}
      {pending.length > 0 ? (
        <Text variant="muted" className="text-sm">
          {unsyncedLabel(pending.length)}
          {failed > 0 ? ` · ${failed} couldn’t sync` : ''}
        </Text>
      ) : null}
      {online && pending.length > 0 ? (
        <LoadingButton
          variant="outline"
          size="sm"
          className="min-h-11"
          accessibilityLabel="Sync workouts now"
          isLoading={isSyncing}
          loadingText="Syncing…"
          onPress={() => void syncNow()}>
          <Text>Sync now</Text>
        </LoadingButton>
      ) : null}
    </View>
  );
}
