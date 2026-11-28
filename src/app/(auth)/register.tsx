import { zodResolver } from '@hookform/resolvers/zod';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { AuthServiceError } from '@/features/auth/api';
import { AuthScreen } from '@/features/auth/components/AuthScreen';
import {
  AuthErrorMessage,
  FormField,
  PasswordInput,
} from '@/features/auth/components/FormField';
import { useSignUp } from '@/features/auth/queries';
import { registrationSchema, type RegistrationValues } from '@/features/auth/schemas';

export default function RegisterScreen() {
  const signUp = useSignUp();
  const [visibleField, setVisibleField] = useState<'password' | 'confirm' | null>(null);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegistrationValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: { email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    try {
      const result = await signUp.mutateAsync({ email, password });

      if (result.requiresEmailConfirmation) {
        router.replace({
          pathname: '/verify-code',
          params: { email: result.email, type: 'signup', sent: '1' },
        });
      }
    } catch (error) {
      if (error instanceof AuthServiceError && error.code === 'weak_password') {
        setError('password', { message: error.message }, { shouldFocus: true });
        return;
      }

      setError('root.server', {
        message:
          error instanceof AuthServiceError
            ? error.message
            : 'Unable to create the account. Try again.',
      });
    }
  });

  return (
    <AuthScreen
      title="Create your account"
      description="Start building a consistent training history."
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
              placeholder="you@example.com"
              returnKeyType="next"
              value={value}
            />
          </FormField>
        )}
      />

      <Controller
        control={control}
        name="password"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="Password" error={errors.password?.message}>
            <PasswordInput
              ref={ref}
              accessibilityLabel="Password"
              aria-invalid={Boolean(errors.password)}
              autoCapitalize="none"
              autoComplete="new-password"
              isVisible={visibleField === 'password'}
              onBlur={onBlur}
              onChangeText={onChange}
              onToggleVisibility={() =>
                setVisibleField((field) => (field === 'password' ? null : 'password'))
              }
              placeholder="At least 8 characters"
              returnKeyType="next"
              value={value}
            />
          </FormField>
        )}
      />

      <Controller
        control={control}
        name="confirmPassword"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="Confirm password" error={errors.confirmPassword?.message}>
            <PasswordInput
              ref={ref}
              accessibilityLabel="Confirm password"
              aria-invalid={Boolean(errors.confirmPassword)}
              autoCapitalize="none"
              autoComplete="new-password"
              isVisible={visibleField === 'confirm'}
              onBlur={onBlur}
              onChangeText={onChange}
              onSubmitEditing={() => void onSubmit()}
              onToggleVisibility={() =>
                setVisibleField((field) => (field === 'confirm' ? null : 'confirm'))
              }
              placeholder="Repeat your password"
              returnKeyType="done"
              value={value}
            />
          </FormField>
        )}
      />

      <Text variant="muted">Use 8–72 characters with at least one letter and one number.</Text>

      <LoadingButton
        accessibilityLabel="Create account"
        isLoading={isSubmitting || signUp.isPending}
        loadingText="Creating account…"
        onPress={() => void onSubmit()}>
        <Text>Create account</Text>
      </LoadingButton>
    </AuthScreen>
  );
}
