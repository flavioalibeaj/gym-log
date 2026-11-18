import { zodResolver } from '@hookform/resolvers/zod';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { AuthScreen } from '@/features/auth/components/AuthScreen';
import {
  AuthErrorMessage,
  FormField,
  PasswordInput,
} from '@/features/auth/components/FormField';
import { useAuth } from '@/features/auth/hooks/useAuth';
import {
  registrationSchema,
  type RegistrationValues,
} from '@/features/auth/schemas/auth.schema';
import { AuthServiceError } from '@/features/auth/services/auth.service';

export default function RegisterScreen() {
  const { signUp } = useAuth();
  const [visibleField, setVisibleField] = useState<'password' | 'confirm' | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegistrationValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: { email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);

    try {
      const result = await signUp(values.email, values.password);

      if (result.requiresEmailConfirmation) {
        router.replace({ pathname: '/verify-email', params: { email: result.email } });
      }
    } catch (error) {
      setSubmitError(
        error instanceof AuthServiceError
          ? error.message
          : 'Unable to create the account. Try again.'
      );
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
      <AuthErrorMessage message={submitError} />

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

      <Button disabled={isSubmitting} onPress={() => void onSubmit()}>
        <Text>{isSubmitting ? 'Creating account…' : 'Create account'}</Text>
      </Button>
    </AuthScreen>
  );
}
