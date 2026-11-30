import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { formatCountdown } from '@/features/workout/format';
import { useNow } from '@/features/workout/hooks/useNow';
import type { RestTimer } from '@/features/workout/schemas';

type RestTimerBarProps = {
  rest: RestTimer;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
};

/** Counts down to the stored end time (SPEC 3.8), with −15s / +15s / Skip. */
export function RestTimerBar({ rest, onAdjust, onSkip }: RestTimerBarProps) {
  const now = useNow(250);
  const remaining = Date.parse(rest.endsAt) - now;
  const over = remaining <= 0;
  const done = rest.totalSeconds > 0 ? Math.min(1, 1 - remaining / (rest.totalSeconds * 1000)) : 1;
  const label = over ? 'Rest is over' : `Rest ${formatCountdown(remaining)}`;

  return (
    <View className="gap-2 border-b border-border bg-card px-4 py-3">
      <View className="flex-row items-center gap-2">
        <Text
          className="flex-1 text-lg font-semibold"
          accessibilityRole="timer"
          // Only announce the end: a live region on the ticking countdown is read out every second.
          accessibilityLiveRegion={over ? 'polite' : 'none'}
          accessibilityLabel={over ? 'Rest is over' : `Rest, ${formatCountdown(remaining)} left`}>
          {label}
        </Text>
        <Button variant="outline" size="sm" className="min-h-11 min-w-11" accessibilityLabel="Rest 15 seconds less" onPress={() => onAdjust(-15)}>
          <Text>−15s</Text>
        </Button>
        <Button variant="outline" size="sm" className="min-h-11 min-w-11" accessibilityLabel="Rest 15 seconds more" onPress={() => onAdjust(15)}>
          <Text>+15s</Text>
        </Button>
        <Button variant="secondary" size="sm" className="min-h-11 min-w-11" accessibilityLabel={over ? 'Dismiss rest timer' : 'Skip rest'} onPress={onSkip}>
          <Text>{over ? 'Done' : 'Skip'}</Text>
        </Button>
      </View>
      <View className="h-1.5 overflow-hidden rounded-full bg-muted">
        {/* Width is a computed value, which Tailwind classes can't express. */}
        <View className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, done) * 100}%` }} />
      </View>
    </View>
  );
}
