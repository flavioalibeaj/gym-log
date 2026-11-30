import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';

const TAG = 'active-workout';

/** Keeps the screen on during a workout, if enabled in Settings (SPEC 3.8). */
export function useWorkoutKeepAwake(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    activateKeepAwakeAsync(TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(TAG).catch(() => {});
    };
  }, [enabled]);
}
