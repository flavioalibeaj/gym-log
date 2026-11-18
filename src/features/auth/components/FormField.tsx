import type { PropsWithChildren } from 'react';
import { Pressable, View } from 'react-native';

import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

type FormFieldProps = PropsWithChildren<{
  label: string;
  error?: string;
}>;

export function FormField({ label, error, children }: FormFieldProps) {
  return (
    <View className="gap-2">
      <Text variant="small">{label}</Text>
      {children}
      {error ? (
        <Text className="text-sm text-destructive" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

type PasswordInputProps = React.ComponentProps<typeof Input> & {
  isVisible: boolean;
  onToggleVisibility: () => void;
};

export function PasswordInput({
  className,
  isVisible,
  onToggleVisibility,
  ...props
}: PasswordInputProps) {
  return (
    <View className="relative">
      <Input
        {...props}
        className={cn('pr-20', className)}
        secureTextEntry={!isVisible}
      />
      <Pressable
        accessibilityLabel={isVisible ? 'Hide password' : 'Show password'}
        accessibilityRole="button"
        className="absolute bottom-0 right-0 top-0 justify-center px-3"
        onPress={onToggleVisibility}>
        <Text variant="small" className="text-muted-foreground">
          {isVisible ? 'Hide' : 'Show'}
        </Text>
      </Pressable>
    </View>
  );
}

export function AuthErrorMessage({ message }: { message?: string | null }) {
  if (!message) return null;

  return (
    <View className="rounded-md border border-destructive/40 bg-destructive/10 p-3">
      <Text className="text-sm text-destructive" accessibilityLiveRegion="polite">
        {message}
      </Text>
    </View>
  );
}
