import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert, View } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Text } from '@/components/ui/text';
import { AccountServiceError } from '@/features/account/api';
import { FormScreen } from '@/features/account/components/FormScreen';
import { useDeleteAccount } from '@/features/account/queries';
import { deleteAccountSchema, type DeleteAccountValues } from '@/features/account/schemas';
import { AuthErrorMessage, FormField, PasswordInput } from '@/features/auth/components/FormField';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { usePendingWorkouts } from '@/features/workout/store';

/**
 * Delete account (SPEC 3.3): explanation, password, final confirmation. On
 * success the app signs out and the route guard shows the login screen.
 */
export function DeleteAccountForm() {
  const { user } = useAuth();
  const deleteAccount = useDeleteAccount();
  const pending = usePendingWorkouts();
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<DeleteAccountValues>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { password: '' },
  });

  const remove = async (password: string) => {
    try {
      await deleteAccount.mutateAsync(password);
    } catch (error) {
      if (error instanceof AccountServiceError && error.code === 'wrong_password') {
        setError('password', { message: error.message }, { shouldFocus: true });
        return;
      }
      setError('root.server', {
        message:
          error instanceof AccountServiceError
            ? error.message
            : "Your account couldn't be deleted. Try again.",
      });
    }
  };

  const onSubmit = handleSubmit(({ password }) => {
    Alert.alert('Delete your account?', 'This permanently deletes everything and can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete account', style: 'destructive', onPress: () => void remove(password) },
    ]);
  });

  const isDeleting = isSubmitting || deleteAccount.isPending;

  return (
    <FormScreen>
      <View className="gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4">
        <Text className="text-base font-semibold text-destructive">This can’t be undone</Text>
        <Text className="text-base leading-6 text-foreground">
          This permanently deletes your account, programs, workouts, notes and custom exercises.
          This can&apos;t be undone.
        </Text>
        {pending.length > 0 ? (
          <Text className="text-base leading-6 text-foreground">
            Workouts on this phone that haven&apos;t synced are deleted too.
          </Text>
        ) : null}
      </View>

      <Text variant="muted" className="text-base leading-6">
        Enter the password for {user?.email ?? 'your account'} to confirm.
      </Text>

      <AuthErrorMessage message={errors.root?.server?.message} />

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
              autoComplete="current-password"
              editable={!isDeleting}
              isVisible={isPasswordVisible}
              onBlur={onBlur}
              onChangeText={onChange}
              onToggleVisibility={() => setIsPasswordVisible((visible) => !visible)}
              returnKeyType="done"
              value={value}
            />
          </FormField>
        )}
      />

      <LoadingButton
        accessibilityLabel="Delete account"
        variant="destructive"
        isLoading={isDeleting}
        loadingText="Deleting account…"
        onPress={() => void onSubmit()}>
        <Text>Delete account</Text>
      </LoadingButton>
    </FormScreen>
  );
}
