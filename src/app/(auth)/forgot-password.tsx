import { zodResolver } from '@hookform/resolvers/zod';
import { Link, router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { AuthServiceError } from '@/features/auth/api';
import { AuthScreen } from '@/features/auth/components/AuthScreen';
import { AuthErrorMessage, FormField } from '@/features/auth/components/FormField';
import { useRequestPasswordReset } from '@/features/auth/queries';
import { forgotPasswordSchema, type ForgotPasswordValues } from '@/features/auth/schemas';

export default function ForgotPasswordScreen() {
  const requestPasswordReset = useRequestPasswordReset();
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    try {
      await requestPasswordReset.mutateAsync(email);
      // Same next step whether or not the account exists, so registered emails aren't revealed.
      router.push({
        pathname: '/verify-code',
        params: { email: email.trim(), type: 'recovery', sent: '1' },
      });
    } catch (error) {
      setError('root.server', {
        message: error instanceof AuthServiceError ? error.message : 'Unable to send the code.',
      });
    }
  });

  return (
    <AuthScreen
      title="Reset your password"
      description="Enter your email and we'll send you a 6-digit code to reset your password."
      footer={
        <Link href="/login" asChild>
          <Button variant="link">
            <Text>Back to sign in</Text>
          </Button>
        </Link>
      }>
      <AuthErrorMessage message={errors.root?.server?.message} />
      <Controller
        control={control}
        name="email"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="Email" error={errors.email?.message}>
            <Input
              ref={ref}
              accessibilityLabel="Email"
              aria-invalid={Boolean(errors.email)}
              autoCapitalize="none"
              autoComplete="email"
              inputMode="email"
              keyboardType="email-address"
              onBlur={onBlur}
              onChangeText={onChange}
              onSubmitEditing={() => void onSubmit()}
              placeholder="you@example.com"
              returnKeyType="send"
              value={value}
            />
          </FormField>
        )}
      />
      <LoadingButton
        accessibilityLabel="Send code"
        isLoading={isSubmitting || requestPasswordReset.isPending}
        loadingText="Sending…"
        onPress={() => void onSubmit()}>
        <Text>Send code</Text>
      </LoadingButton>
    </AuthScreen>
  );
}
