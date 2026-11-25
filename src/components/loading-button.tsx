import type { ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';

import { Button, type ButtonProps } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

type LoadingButtonProps = Omit<ButtonProps, 'children'> & {
  isLoading: boolean;
  children: ReactNode;
  loadingText?: string;
};

const spinnerVariants = {
  default: 'text-primary-foreground',
  destructive: 'text-white',
  outline: 'text-foreground',
  secondary: 'text-secondary-foreground',
  ghost: 'text-foreground',
  link: 'text-primary',
} as const;

export function LoadingButton({
  isLoading,
  loadingText,
  children,
  disabled,
  variant,
  className,
  ...props
}: LoadingButtonProps) {
  return (
    <Button
      {...props}
      variant={variant}
      className={className}
      disabled={disabled || isLoading}
      accessibilityState={{ disabled: disabled || isLoading, busy: isLoading }}>
      {isLoading ? (
        <ActivityIndicator size="small" className={spinnerVariants[variant ?? 'default']} />
      ) : null}
      {isLoading && loadingText ? <Text>{loadingText}</Text> : children}
    </Button>
  );
}
