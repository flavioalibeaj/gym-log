import { Pressable } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

type ChipProps = Omit<React.ComponentProps<typeof Pressable>, 'children'> & {
  label: string;
  /** Leave out for a one-tap action chip (e.g. "+2 weeks"), so it isn't read as "not selected". */
  selected?: boolean;
  textClassName?: string;
};

/** A toggleable pill, or an action pill without `selected`. At least 44pt tall. */
export function Chip({ label, selected, className, textClassName, ...props }: ChipProps) {
  const disabled = !!props.disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={selected === undefined ? { disabled } : { selected, disabled }}
      className={cn(
        'min-h-11 items-center justify-center rounded-full border px-4',
        selected
          ? 'border-primary bg-primary active:bg-primary/90'
          : 'border-border bg-background active:bg-accent dark:bg-input/30',
        className
      )}
      {...props}>
      <Text
        className={cn(
          'text-sm font-medium',
          selected ? 'text-primary-foreground' : 'text-foreground',
          textClassName
        )}>
        {label}
      </Text>
    </Pressable>
  );
}
