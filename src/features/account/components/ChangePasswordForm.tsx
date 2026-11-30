import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Text } from '@/components/ui/text';
import { AccountServiceError } from '@/features/account/api';
import { FormScreen } from '@/features/account/components/FormScreen';
import { useChangePassword } from '@/features/account/queries';
import { changePasswordSchema, type ChangePasswordValues } from '@/features/account/schemas';
import { AuthErrorMessage, FormField, PasswordInput } from '@/features/auth/components/FormField';

type VisibleField = keyof ChangePasswordValues | null;

export function ChangePasswordForm() {
  const changePassword = useChangePassword();
  const [visibleField, setVisibleField] = useState<VisibleField>(null);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const toggle = (field: keyof ChangePasswordValues) =>
    setVisibleField((current) => (current === field ? null : field));

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    try {
      await changePassword.mutateAsync({ currentPassword, newPassword });
      Alert.alert('Password changed', 'Use your new password the next time you sign in.');
      router.back();
    } catch (error) {
      if (error instanceof AccountServiceError) {
        if (error.code === 'wrong_password') {
          setError('currentPassword', { message: error.message }, { shouldFocus: true });
          return;
        }
        if (error.code === 'same_password' || error.code === 'weak_password') {
          setError('newPassword', { message: error.message }, { shouldFocus: true });
          return;
        }
        setError('root.server', { message: error.message });
        return;
      }
      setError('root.server', { message: 'Unable to change the password. Try again.' });
    }
  });

  return (
    <FormScreen description="Enter your current password, then choose a new one.">
      <AuthErrorMessage message={errors.root?.server?.message} />

      <Controller
        control={control}
        name="currentPassword"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="Current password" error={errors.currentPassword?.message}>
            <PasswordInput
              ref={ref}
              accessibilityLabel="Current password"
              aria-invalid={Boolean(errors.currentPassword)}
              autoCapitalize="none"
              autoComplete="current-password"
              isVisible={visibleField === 'currentPassword'}
              onBlur={onBlur}
              onChangeText={onChange}
              onToggleVisibility={() => toggle('currentPassword')}
              returnKeyType="next"
              value={value}
            />
          </FormField>
        )}
      />

      <Controller
        control={control}
        name="newPassword"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="New password" error={errors.newPassword?.message}>
            <PasswordInput
              ref={ref}
              accessibilityLabel="New password"
              aria-invalid={Boolean(errors.newPassword)}
              autoCapitalize="none"
              autoComplete="new-password"
              isVisible={visibleField === 'newPassword'}
              onBlur={onBlur}
              onChangeText={onChange}
              onToggleVisibility={() => toggle('newPassword')}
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
              isVisible={visibleField === 'confirmPassword'}
              onBlur={onBlur}
              onChangeText={onChange}
              onSubmitEditing={() => void onSubmit()}
              onToggleVisibility={() => toggle('confirmPassword')}
              placeholder="Repeat your new password"
              returnKeyType="done"
              value={value}
            />
          </FormField>
        )}
      />

      <LoadingButton
        accessibilityLabel="Change password"
        isLoading={isSubmitting || changePassword.isPending}
        loadingText="Changing password…"
        onPress={() => void onSubmit()}>
        <Text>Change password</Text>
      </LoadingButton>
    </FormScreen>
  );
}
