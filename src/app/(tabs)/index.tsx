import { colorScheme } from 'nativewind';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/badge';
import { LoadingButton } from '@/components/loading-button';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSignOut } from '@/features/auth/queries';
import { AuthServiceError } from '@/features/auth/api';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function HomeScreen() {
  const { user } = useAuth();
  const signOut = useSignOut();
  const currentColorScheme = useColorScheme();
  const isDark = currentColorScheme === 'dark';

  const toggleColorScheme = () => {
    colorScheme.set(isDark ? 'light' : 'dark');
  };

  let signOutError: string | null = null;
  if (signOut.isError) {
    signOutError =
      signOut.error instanceof AuthServiceError
        ? signOut.error.message
        : 'Unable to sign out. Try again.';
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerClassName="mx-auto w-full max-w-xl gap-6 px-5 pb-32 pt-8"
        keyboardShouldPersistTaps="handled">
        <View className="gap-2">
          <View className="flex-row items-center gap-2">
            <Badge>
              <Text>NativeWind</Text>
            </Badge>
            <Badge variant="secondary">
              <Text>Reusables</Text>
            </Badge>
          </View>
          <Text variant="h1" className="text-left">
            UI component showcase
          </Text>
          <Text variant="lead">
            Reusable, typed components styled with shared light and dark theme tokens.
          </Text>
        </View>

        <Card>
          <CardHeader>
            <CardTitle>Log a workout</CardTitle>
            <CardDescription>Try the generated input and button components.</CardDescription>
          </CardHeader>
          <CardContent className="gap-3">
            <Input
              accessibilityLabel="Exercise name"
              placeholder="Exercise name"
              returnKeyType="next"
            />
            <Input
              accessibilityLabel="Weight in kilograms"
              inputMode="decimal"
              placeholder="Weight (kg)"
              returnKeyType="done"
            />
          </CardContent>
          <CardFooter className="gap-3">
            <Button className="flex-1" onPress={() => {}}>
              <Text>Save set</Text>
            </Button>
            <Button variant="outline" onPress={toggleColorScheme}>
              <Text>{isDark ? 'Use light' : 'Use dark'}</Text>
            </Button>
          </CardFooter>
        </Card>

        <View className="gap-3 rounded-xl border border-border bg-muted/40 p-5">
          <Text variant="h3">Theme preview</Text>
          <Text variant="muted">
            Dark mode is the default. Use the button above to switch themes for this session.
          </Text>
          <View className="flex-row flex-wrap gap-2">
            <Badge variant="outline">
              <Text>{isDark ? 'Dark' : 'Light'}</Text>
            </Badge>
            <Badge variant="destructive">
              <Text>Example badge</Text>
            </Badge>
          </View>
          <View className="mt-2 gap-3 border-t border-border pt-4">
            <Text variant="muted">Signed in as {user?.email ?? 'authenticated user'}</Text>
            {signOutError ? <Text className="text-sm text-destructive">{signOutError}</Text> : null}
            <LoadingButton
              accessibilityLabel="Sign out"
              variant="outline"
              isLoading={signOut.isPending}
              loadingText="Signing out…"
              onPress={() => signOut.mutate()}>
              <Text>Sign out</Text>
            </LoadingButton>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
