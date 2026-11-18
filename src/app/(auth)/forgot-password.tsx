import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { AuthScreen } from '@/features/auth/components/AuthScreen';
import { AuthErrorMessage, FormField } from '@/features/auth/components/FormField';
import { useAuth } from '@/features/auth/hooks/useAuth';
import {
  forgotPasswordSchema,
  type ForgotPasswordValues,
} from '@/features/auth/schemas/auth.schema';
import { AuthServiceError } from '@/features/auth/services/auth.service';

export default function ForgotPasswordScreen() {
  const { requestPasswordReset } = useAuth();
  const [isSent, setIsSent] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    setSubmitError(null);

    try {
      await requestPasswordReset(email);
      setIsSent(true);
    } catch (error) {
      setSubmitError(
        error instanceof AuthServiceError ? error.message : 'Unable to send the reset email.'
      );
    }
  });

  return (
    <AuthScreen
      title="Reset your password"
      description="We’ll send instructions if an account can receive password reset email."
      footer={
        <Link href="/login" asChild>
          <Button variant="link">
            <Text>Back to sign in</Text>
          </Button>
        </Link>
      }>
      {isSent ? (
        <Text className="leading-6">
          If an account exists for that email, a password reset link is on its way. Check your
          inbox and spam folder.
        </Text>
      ) : (
        <>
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
                  onSubmitEditing={() => void onSubmit()}
                  placeholder="you@example.com"
                  returnKeyType="send"
                  value={value}
                />
              </FormField>
            )}
          />
          <Button disabled={isSubmitting} onPress={() => void onSubmit()}>
            <Text>{isSubmitting ? 'Sending…' : 'Send reset link'}</Text>
          </Button>
        </>
      )}
    </AuthScreen>
  );
}
