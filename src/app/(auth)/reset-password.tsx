import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { AuthServiceError } from '@/features/auth/api';
import { AuthScreen } from '@/features/auth/components/AuthScreen';
import {
  AuthErrorMessage,
  FormField,
  PasswordInput,
} from '@/features/auth/components/FormField';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useUpdatePassword } from '@/features/auth/queries';
import { resetPasswordSchema, type ResetPasswordValues } from '@/features/auth/schemas';

export default function ResetPasswordScreen() {
  const { session, isPasswordRecovery } = useAuth();
  const updatePassword = useUpdatePassword();
  const [visibleField, setVisibleField] = useState<'password' | 'confirm' | null>(null);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async ({ password }) => {
    try {
      await updatePassword.mutateAsync(password);
    } catch (error) {
      if (
        error instanceof AuthServiceError &&
        (error.code === 'weak_password' || error.code === 'same_password')
      ) {
        setError('password', { message: error.message }, { shouldFocus: true });
        return;
      }

      setError('root.server', {
        message:
          error instanceof AuthServiceError ? error.message : 'Unable to update the password.',
      });
    }
  });

  if (!session || !isPasswordRecovery) {
    return (
      <AuthScreen
        title="Reset your password"
        description="Request a 6-digit code first, then choose a new password.">
        <Link href="/forgot-password" asChild>
          <Button>
            <Text>Send me a code</Text>
          </Button>
        </Link>
        <Link href="/login" asChild>
          <Button variant="outline">
            <Text>Back to sign in</Text>
          </Button>
        </Link>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title="Choose a new password"
      description="Code accepted. Choose a new password; you'll be signed in afterwards.">
      <AuthErrorMessage message={errors.root?.server?.message} />

      <Controller
        control={control}
        name="password"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="New password" error={errors.password?.message}>
            <PasswordInput
              ref={ref}
              accessibilityLabel="New password"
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
          <FormField label="Confirm new password" error={errors.confirmPassword?.message}>
            <PasswordInput
              ref={ref}
              accessibilityLabel="Confirm new password"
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
              placeholder="Repeat your new password"
              returnKeyType="done"
              value={value}
            />
          </FormField>
        )}
      />

      <LoadingButton
        accessibilityLabel="Update password"
        isLoading={isSubmitting || updatePassword.isPending}
        loadingText="Updating password…"
        onPress={() => void onSubmit()}>
        <Text>Update password</Text>
      </LoadingButton>
    </AuthScreen>
  );
}
