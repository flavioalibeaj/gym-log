import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { WEEKDAY_NAMES, WEEKDAY_SHORT, WEEKDAYS_MONDAY_FIRST } from '@/features/programs/schedule';
import { cn } from '@/lib/utils';

type WeekdayPickerProps = {
  /** Used in accessibility labels, e.g. "Push A". */
  dayName: string;
  value: number | null;
  onChange: (weekday: number | null) => void;
  /** Weekdays already used by other days (shown dimmed, still selectable). */
  taken?: readonly number[];
  /** Tapping the selected weekday again clears it. */
  allowNone?: boolean;
};

/** Seven compact toggles, Monday first. Each is 44pt tall. */
export function WeekdayPicker({ dayName, value, onChange, taken = [], allowNone }: WeekdayPickerProps) {
  return (
    <View accessibilityRole="radiogroup" className="flex-row gap-1">
      {WEEKDAYS_MONDAY_FIRST.map((weekday) => {
        const selected = value === weekday;
        const isTaken = !selected && taken.includes(weekday);
        return (
          <Pressable
            key={weekday}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={`${dayName} on ${WEEKDAY_NAMES[weekday]}`}
            className={cn(
              'min-h-11 flex-1 items-center justify-center rounded-md border',
              selected
                ? 'border-primary bg-primary active:bg-primary/90'
                : 'border-border bg-background active:bg-accent dark:bg-input/30',
              isTaken && 'opacity-50'
            )}
            onPress={() => onChange(selected && allowNone ? null : weekday)}>
            <Text
              className={cn(
                'text-xs font-medium',
                selected ? 'text-primary-foreground' : 'text-foreground'
              )}>
              {WEEKDAY_SHORT[weekday]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
