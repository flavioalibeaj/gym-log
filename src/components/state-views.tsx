import { router } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

/**
 * Shared full-screen states for loading, errors and "not found".
 * `className` lets an inline section drop `flex-1` (e.g. `flex-none py-8`).
 */
export function LoadingView({ label, className }: { label: string; className?: string }) {
  return (
    <View
      className={cn('flex-1 items-center justify-center gap-3 bg-background', className)}
      accessible
      accessibilityLabel={label}>
      <ActivityIndicator />
      <Text variant="muted">{label}</Text>
    </View>
  );
}

export function ErrorView({
  message,
  onRetry,
  className,
}: {
  message: string;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <View className={cn('flex-1 items-center justify-center gap-3 bg-background px-8', className)}>
      <Text className="text-center">{message}</Text>
      <Button variant="outline" accessibilityLabel="Try again" onPress={onRetry}>
        <Text>Try again</Text>
      </Button>
    </View>
  );
}

export function NotFoundView({ message, className }: { message: string; className?: string }) {
  return (
    <View className={cn('flex-1 items-center justify-center gap-3 bg-background px-8', className)}>
      <Text className="text-center">{message}</Text>
      <Button variant="outline" accessibilityLabel="Go back" onPress={() => router.back()}>
        <Text>Go back</Text>
      </Button>
    </View>
  );
}

/** A centered message for an empty list or section, with an optional action. */
export function EmptyView({
  message,
  actionLabel,
  actionAccessibilityLabel,
  onAction,
  className,
}: {
  message: string;
  actionLabel?: string;
  /** Defaults to `actionLabel`. */
  actionAccessibilityLabel?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <View className={cn('items-center justify-center gap-3 px-8 py-10', className)}>
      <Text variant="muted" className="text-center">
        {message}
      </Text>
      {actionLabel && onAction ? (
        <Button
          variant="outline"
          accessibilityLabel={actionAccessibilityLabel ?? actionLabel}
          onPress={onAction}>
          <Text>{actionLabel}</Text>
        </Button>
      ) : null}
    </View>
  );
}

export function InlineError({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <View className="rounded-md border border-destructive/40 bg-destructive/10 p-3">
      <Text className="text-sm text-destructive" accessibilityLiveRegion="polite">
        {message}
      </Text>
    </View>
  );
}
