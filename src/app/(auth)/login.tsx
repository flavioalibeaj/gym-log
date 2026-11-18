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
import { loginSchema, type LoginValues } from '@/features/auth/schemas/auth.schema';
import { AuthServiceError } from '@/features/auth/services/auth.service';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);

    try {
      await signIn(values.email, values.password);
    } catch (error) {
      if (error instanceof AuthServiceError && error.code === 'email_not_confirmed') {
        router.push({ pathname: '/verify-email', params: { email: values.email.trim() } });
        return;
      }

      setSubmitError(
        error instanceof AuthServiceError ? error.message : 'Unable to sign in. Try again.'
      );
    }
  });

  return (
    <AuthScreen
      title="Welcome back"
      description="Sign in to continue tracking your training."
      footer={
        <Link href="/register" asChild>
          <Button variant="link">
            <Text>Create an account</Text>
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
              autoComplete="current-password"
              isVisible={isPasswordVisible}
              onBlur={onBlur}
              onChangeText={onChange}
              onSubmitEditing={() => void onSubmit()}
              onToggleVisibility={() => setIsPasswordVisible((visible) => !visible)}
              placeholder="Your password"
              returnKeyType="done"
              value={value}
            />
          </FormField>
        )}
      />

      <Link href="/forgot-password" asChild>
        <Button variant="link" className="self-start px-0">
          <Text>Forgot password?</Text>
        </Button>
      </Link>

      <Button disabled={isSubmitting} onPress={() => void onSubmit()}>
        <Text>{isSubmitting ? 'Signing in…' : 'Sign in'}</Text>
      </Button>
    </AuthScreen>
  );
}
