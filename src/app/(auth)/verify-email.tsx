import { Link, useLocalSearchParams } from 'expo-router';

import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { AuthServiceError } from '@/features/auth/api';
import { AuthScreen } from '@/features/auth/components/AuthScreen';
import { AuthErrorMessage } from '@/features/auth/components/FormField';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useResendVerification } from '@/features/auth/queries';
import { emailSchema } from '@/features/auth/schemas';

export default function VerifyEmailScreen() {
  const params = useLocalSearchParams<{ email?: string | string[] }>();
  const rawEmail = Array.isArray(params.email) ? params.email[0] : params.email;
  // Deep-link params are untrusted input: validate with the same email schema as the forms.
  const parsedEmail = emailSchema.safeParse(rawEmail);
  const email = parsedEmail.success ? parsedEmail.data : undefined;
  const { callbackError, clearCallbackError } = useAuth();
  const resendVerification = useResendVerification();

  const resend = () => {
    if (!email || resendVerification.isPending) return;

    clearCallbackError();
    resendVerification.mutate(email);
  };

  let submitError: string | null = null;
  if (resendVerification.isError) {
    submitError =
      resendVerification.error instanceof AuthServiceError
        ? resendVerification.error.message
        : 'Unable to resend the verification email.';
  }

  return (
    <AuthScreen
      title="Verify your email"
      description="Open the verification link on this device to finish creating your account."
      footer={
        <Link href="/login" asChild>
          <Button variant="link">
            <Text>Back to sign in</Text>
          </Button>
        </Link>
      }>
      <AuthErrorMessage message={callbackError?.message ?? submitError} />
      <Text className="leading-6">
        {email
          ? `We sent verification instructions to ${email}.`
          : 'Check the inbox for the email address used during registration.'}
      </Text>
      {resendVerification.isSuccess ? (
        <Text className="text-sm text-foreground" accessibilityLiveRegion="polite">
          A new verification email was sent. Check your inbox and spam folder.
        </Text>
      ) : null}
      <LoadingButton
        accessibilityLabel="Resend verification email"
        disabled={!email}
        isLoading={resendVerification.isPending}
        loadingText="Sending…"
        onPress={resend}>
        <Text>Resend verification email</Text>
      </LoadingButton>
    </AuthScreen>
  );
}
