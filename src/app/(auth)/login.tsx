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
import { useSignIn } from '@/features/auth/queries';
import { loginSchema, type LoginValues } from '@/features/auth/schemas';

export default function LoginScreen() {
  const signIn = useSignIn();
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await signIn.mutateAsync(values);
    } catch (error) {
      if (error instanceof AuthServiceError && error.code === 'email_not_confirmed') {
        router.push({
          pathname: '/verify-code',
          params: { email: values.email.trim(), type: 'signup' },
        });
        return;
      }

      setError('root.server', {
        message:
          error instanceof AuthServiceError ? error.message : 'Unable to sign in. Try again.',
      });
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

      <LoadingButton
        accessibilityLabel="Sign in"
        isLoading={isSubmitting || signIn.isPending}
        loadingText="Signing in…"
        onPress={() => void onSubmit()}>
        <Text>Sign in</Text>
      </LoadingButton>
    </AuthScreen>
  );
}
