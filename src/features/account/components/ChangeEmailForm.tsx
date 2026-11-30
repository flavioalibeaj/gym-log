import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert } from 'react-native';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { AccountServiceError } from '@/features/account/api';
import { FormScreen } from '@/features/account/components/FormScreen';
import {
  useRequestEmailChange,
  useResendEmailChangeCode,
  useVerifyEmailChange,
} from '@/features/account/queries';
import {
  changeEmailSchema,
  emailChangeCodeSchema,
  type ChangeEmailValues,
  type EmailChangeCodeValues,
} from '@/features/account/schemas';
import { AuthErrorMessage, FormField, PasswordInput } from '@/features/auth/components/FormField';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useResendCooldown } from '@/features/auth/hooks/useResendCooldown';

/**
 * Change email (SPEC 3.2): password + new email → Supabase emails a 6-digit
 * code to the new address → entering it changes the email.
 */
export function ChangeEmailForm() {
  const [newEmail, setNewEmail] = useState<string | null>(null);

  if (newEmail) return <VerifyStep newEmail={newEmail} onBack={() => setNewEmail(null)} />;
  return <RequestStep onCodeSent={setNewEmail} />;
}

function RequestStep({ onCodeSent }: { onCodeSent: (email: string) => void }) {
  const { user } = useAuth();
  const request = useRequestEmailChange();
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangeEmailValues>({
    resolver: zodResolver(changeEmailSchema),
    defaultValues: { newEmail: '', password: '' },
  });

  const onSubmit = handleSubmit(async ({ newEmail, password }) => {
    try {
      await request.mutateAsync({ newEmail, password });
      onCodeSent(newEmail);
    } catch (error) {
      if (error instanceof AccountServiceError) {
        if (error.code === 'wrong_password') {
          setError('password', { message: error.message }, { shouldFocus: true });
          return;
        }
        if (error.code === 'same_email' || error.code === 'email_unavailable') {
          setError('newEmail', { message: error.message }, { shouldFocus: true });
          return;
        }
        setError('root.server', { message: error.message });
        return;
      }
      setError('root.server', { message: 'Unable to change the email. Try again.' });
    }
  });

  return (
    <FormScreen
      description={`Your email is ${user?.email ?? 'unknown'}. We'll send a 6-digit code to the new address to confirm it.`}>
      <AuthErrorMessage message={errors.root?.server?.message} />

      <Controller
        control={control}
        name="newEmail"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="New email" error={errors.newEmail?.message}>
            <Input
              ref={ref}
              accessibilityLabel="New email"
              aria-invalid={Boolean(errors.newEmail)}
              autoCapitalize="none"
              autoComplete="email"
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
              autoComplete="current-password"
              isVisible={isPasswordVisible}
              onBlur={onBlur}
              onChangeText={onChange}
              onSubmitEditing={() => void onSubmit()}
              onToggleVisibility={() => setIsPasswordVisible((visible) => !visible)}
              returnKeyType="done"
              value={value}
            />
          </FormField>
        )}
      />

      <LoadingButton
        accessibilityLabel="Send code"
        isLoading={isSubmitting || request.isPending}
        loadingText="Sending code…"
        onPress={() => void onSubmit()}>
        <Text>Send code</Text>
      </LoadingButton>
    </FormScreen>
  );
}

function VerifyStep({ newEmail, onBack }: { newEmail: string; onBack: () => void }) {
  const verify = useVerifyEmailChange();
  const resend = useResendEmailChangeCode();
  const cooldown = useResendCooldown(true);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<EmailChangeCodeValues>({
    resolver: zodResolver(emailChangeCodeSchema),
    defaultValues: { code: '' },
  });

  const onSubmit = handleSubmit(async ({ code }) => {
    try {
      await verify.mutateAsync({ newEmail, code });
      Alert.alert('Email changed', `You now sign in with ${newEmail}.`);
      router.back();
    } catch (error) {
      const message =
        error instanceof AccountServiceError ? error.message : 'Unable to verify the code. Try again.';
      if (error instanceof AccountServiceError && error.code === 'invalid_code') {
        setError('code', { message }, { shouldFocus: true });
        return;
      }
      setError('root.server', { message });
    }
  });

  const onResend = async () => {
    setResendMessage(null);
    try {
      await resend.mutateAsync(newEmail);
      cooldown.start();
      setResendMessage('We sent a new code.');
    } catch (error) {
      setResendMessage(
        error instanceof AccountServiceError ? error.message : 'Unable to send a new code. Try again.'
      );
    }
  };

  return (
    <FormScreen description={`Enter the 6-digit code we sent to ${newEmail}.`}>
      <AuthErrorMessage message={errors.root?.server?.message} />

      <Controller
        control={control}
        name="code"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="Code" error={errors.code?.message}>
            <Input
              ref={ref}
              accessibilityLabel="Code"
              aria-invalid={Boolean(errors.code)}
              autoComplete="one-time-code"
              keyboardType="number-pad"
              maxLength={6}
              onBlur={onBlur}
              onChangeText={onChange}
              onSubmitEditing={() => void onSubmit()}
              placeholder="123456"
              returnKeyType="done"
              textContentType="oneTimeCode"
              value={value}
            />
          </FormField>
        )}
      />

      <LoadingButton
        accessibilityLabel="Confirm new email"
        isLoading={isSubmitting || verify.isPending}
        loadingText="Checking code…"
        onPress={() => void onSubmit()}>
        <Text>Confirm new email</Text>
      </LoadingButton>

      {resendMessage ? (
        <Text variant="muted" accessibilityLiveRegion="polite">
          {resendMessage}
        </Text>
      ) : null}
      <LoadingButton
        accessibilityLabel="Resend code"
        variant="outline"
        className="min-h-11"
        disabled={cooldown.isCoolingDown}
        isLoading={resend.isPending}
        loadingText="Sending…"
        onPress={() => void onResend()}>
        <Text>
          {cooldown.isCoolingDown ? `Resend code (${cooldown.remainingSeconds}s)` : 'Resend code'}
        </Text>
      </LoadingButton>
      <Button variant="ghost" className="min-h-11" accessibilityLabel="Use a different email" onPress={onBack}>
        <Text>Use a different email</Text>
      </Button>
    </FormScreen>
  );
}
