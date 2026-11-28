import { Pressable } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

type ChipProps = Omit<React.ComponentProps<typeof Pressable>, 'children'> & {
  label: string;
  selected: boolean;
  textClassName?: string;
};

/** A toggleable pill. At least 44pt tall so it is easy to hit. */
export function Chip({ label, selected, className, textClassName, ...props }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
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
