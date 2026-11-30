import { Alert, View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Text } from '@/components/ui/text';
import { AuthServiceError } from '@/features/auth/api';
import { useSignOut } from '@/features/auth/queries';
import { useInProgressWorkout } from '@/features/dashboard/hooks/useInProgressWorkout';
import { unsyncedLabel } from '@/features/workout/components/SyncStatus';
import { usePendingWorkouts } from '@/features/workout/store';

/** Log out (Settings → Account). Warns first when workouts are still on this phone. */
export function SignOutButton() {
  const signOut = useSignOut();
  const pending = usePendingWorkouts();
  const inProgress = useInProgressWorkout();

  // Workouts stay on this phone for this account, so warn before signing out.
  const confirmSignOut = () => {
    const waiting = [
      pending.length > 0 ? `${unsyncedLabel(pending.length)} yet.` : null,
      inProgress ? `${inProgress.dayName} is still in progress.` : null,
    ].filter(Boolean);
    if (waiting.length === 0) {
      signOut.mutate();
      return;
    }
    Alert.alert(
      'Log out?',
      `${waiting.join(' ')} It stays on this phone and continues when you sign in again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Log out', style: 'destructive', onPress: () => signOut.mutate() },
      ]
    );
  };

  let signOutError: string | null = null;
  if (signOut.isError) {
    signOutError =
      signOut.error instanceof AuthServiceError
        ? signOut.error.message
        : 'Unable to log out. Try again.';
  }

  return (
    <View className="gap-2">
      {signOutError ? (
        <Text className="text-sm text-destructive" accessibilityLiveRegion="polite">
          {signOutError}
        </Text>
      ) : null}
      <LoadingButton
        accessibilityLabel="Log out"
        variant="outline"
        className="min-h-11"
        isLoading={signOut.isPending}
        loadingText="Logging out…"
        onPress={confirmSignOut}>
        <Text>Log out</Text>
      </LoadingButton>
    </View>
  );
}
