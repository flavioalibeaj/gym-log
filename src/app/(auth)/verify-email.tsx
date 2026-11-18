import { Link, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { AuthScreen } from '@/features/auth/components/AuthScreen';
import { AuthErrorMessage } from '@/features/auth/components/FormField';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { AuthServiceError } from '@/features/auth/services/auth.service';

export default function VerifyEmailScreen() {
  const params = useLocalSearchParams<{ email?: string | string[] }>();
  const email = Array.isArray(params.email) ? params.email[0] : params.email;
  const { callbackError, clearCallbackError, resendVerification } = useAuth();
  const [isResending, setIsResending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const resend = async () => {
    if (!email || isResending) return;

    setIsResending(true);
    setSubmitError(null);
    clearCallbackError();

    try {
      await resendVerification(email);
      setMessage('A new verification email was sent. Check your inbox and spam folder.');
    } catch (error) {
      setSubmitError(
        error instanceof AuthServiceError
          ? error.message
          : 'Unable to resend the verification email.'
      );
    } finally {
      setIsResending(false);
    }
  };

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
      {message ? (
        <Text className="text-sm text-foreground" accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
      <Button disabled={!email || isResending} onPress={resend}>
        <Text>{isResending ? 'Sending…' : 'Resend verification email'}</Text>
      </Button>
    </AuthScreen>
  );
}
