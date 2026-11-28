import { zodResolver } from '@hookform/resolvers/zod';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { AuthServiceError } from '@/features/auth/api';
import { AuthScreen } from '@/features/auth/components/AuthScreen';
import { AuthErrorMessage, FormField } from '@/features/auth/components/FormField';
import { useResendCooldown } from '@/features/auth/hooks/useResendCooldown';
import {
  useRequestPasswordReset,
  useResendSignUpCode,
  useVerifyRecoveryCode,
  useVerifySignUpCode,
} from '@/features/auth/queries';
import {
  verifyCodeParamsSchema,
  verifyCodeSchema,
  type VerifyCodeParams,
  type VerifyCodeValues,
} from '@/features/auth/schemas';

type RawParams = { email?: string | string[]; type?: string | string[]; sent?: string | string[] };

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function VerifyCodeScreen() {
  const raw = useLocalSearchParams<RawParams>();
  // Route params are untrusted input: validate them with the same schemas as the forms.
  const parsed = verifyCodeParamsSchema.safeParse({
    email: firstParam(raw.email),
    type: firstParam(raw.type),
    sent: firstParam(raw.sent),
  });

  if (!parsed.success) {
    return (
      <AuthScreen
        title="Something went wrong"
        description="We couldn't tell which email to verify. Start again from the sign-in screen.">
        <Link href="/login" asChild>
          <Button>
            <Text>Back to sign in</Text>
          </Button>
        </Link>
      </AuthScreen>
    );
  }

  return <VerifyCodeForm {...parsed.data} />;
}

const COPY = {
  signup: {
    title: 'Verify your email',
    submit: 'Verify email',
    submitting: 'Verifying…',
    sent: (email: string) => `We sent a 6-digit code to ${email}.`,
    notSent: (email: string) =>
      `Enter the 6-digit code we sent to ${email}, or request a new one if it has expired.`,
  },
  recovery: {
    title: 'Enter your code',
    submit: 'Continue',
    submitting: 'Checking code…',
    sent: (email: string) => `If an account exists for ${email}, we sent it a 6-digit code.`,
    notSent: (email: string) => `If an account exists for ${email}, we sent it a 6-digit code.`,
  },
} as const;

function VerifyCodeForm({ email, type, sent }: VerifyCodeParams) {
  const copy = COPY[type];
  const verifySignUp = useVerifySignUpCode();
  const verifyRecovery = useVerifyRecoveryCode();
  const resendSignUp = useResendSignUpCode();
  const resendRecovery = useRequestPasswordReset();
  const resend = type === 'signup' ? resendSignUp : resendRecovery;
  const verify = type === 'signup' ? verifySignUp : verifyRecovery;
  const cooldown = useResendCooldown(sent === '1');

  const {
    control,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<VerifyCodeValues>({
    resolver: zodResolver(verifyCodeSchema),
    defaultValues: { code: '' },
  });

  const onSubmit = handleSubmit(async ({ code }) => {
    try {
      await verify.mutateAsync({ email, code });
      // A verified sign-up is a signed-in session: the root guard opens the app.
      if (type === 'recovery') router.replace('/reset-password');
    } catch (error) {
      if (error instanceof AuthServiceError && error.code === 'invalid_code') {
        setError('code', { message: error.message }, { shouldFocus: true });
        return;
      }

      setError('root.server', {
        message:
          error instanceof AuthServiceError ? error.message : 'Unable to verify the code. Try again.',
      });
    }
  });

  const onResend = () => {
    if (cooldown.isCoolingDown || resend.isPending) return;

    clearErrors('root.server');
    resend.mutate(email, {
      onSuccess: () => cooldown.start(),
    });
  };

  let resendError: string | null = null;
  if (resend.isError) {
    resendError =
      resend.error instanceof AuthServiceError
        ? resend.error.message
        : 'Unable to send a new code. Try again.';
  }

  return (
    <AuthScreen
      title={copy.title}
      description={sent === '1' ? copy.sent(email) : copy.notSent(email)}
      footer={
        <Link href="/login" asChild>
          <Button variant="link">
            <Text>Back to sign in</Text>
          </Button>
        </Link>
      }>
      <AuthErrorMessage message={errors.root?.server?.message ?? resendError} />

      <Controller
        control={control}
        name="code"
        render={({ field: { onBlur, onChange, ref, value } }) => (
          <FormField label="6-digit code" error={errors.code?.message}>
            <Input
              ref={ref}
              accessibilityLabel="6-digit code"
              aria-invalid={Boolean(errors.code)}
              autoComplete="one-time-code"
              className="text-center text-2xl tracking-widest"
              inputMode="numeric"
              keyboardType="number-pad"
              maxLength={6}
              onBlur={onBlur}
              onChangeText={(text) => onChange(text.replace(/\D/g, ''))}
              onSubmitEditing={() => void onSubmit()}
              placeholder="000000"
              returnKeyType="done"
              textContentType="oneTimeCode"
              value={value}
            />
          </FormField>
        )}
      />

      <Text variant="muted">Check your spam folder if the email doesn&apos;t arrive.</Text>

      <LoadingButton
        accessibilityLabel={copy.submit}
        isLoading={isSubmitting || verify.isPending}
        loadingText={copy.submitting}
        onPress={() => void onSubmit()}>
        <Text>{copy.submit}</Text>
      </LoadingButton>

      {resend.isSuccess && cooldown.isCoolingDown ? (
        <Text className="text-sm text-foreground" accessibilityLiveRegion="polite">
          A new code is on its way.
        </Text>
      ) : null}

      <LoadingButton
        accessibilityLabel="Resend code"
        disabled={cooldown.isCoolingDown}
        isLoading={resend.isPending}
        loadingText="Sending…"
        onPress={onResend}
        variant="outline">
        <Text>
          {cooldown.isCoolingDown ? `Resend code in ${cooldown.remainingSeconds}s` : 'Resend code'}
        </Text>
      </LoadingButton>
    </AuthScreen>
  );
}
