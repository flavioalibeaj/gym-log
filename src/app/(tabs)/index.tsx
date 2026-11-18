import { colorScheme } from 'nativewind';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/badge';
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
import { AuthServiceError } from '@/features/auth/services/auth.service';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function HomeScreen() {
  const { signOut, user } = useAuth();
  const currentColorScheme = useColorScheme();
  const isDark = currentColorScheme === 'dark';
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const toggleColorScheme = () => {
    colorScheme.set(isDark ? 'light' : 'dark');
  };

  const handleSignOut = async () => {
    if (isSigningOut) return;

    setIsSigningOut(true);
    setSignOutError(null);

    try {
      await signOut();
    } catch (error) {
      setSignOutError(
        error instanceof AuthServiceError ? error.message : 'Unable to sign out. Try again.'
      );
      setIsSigningOut(false);
    }
  };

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
            <Button variant="outline" disabled={isSigningOut} onPress={handleSignOut}>
              <Text>{isSigningOut ? 'Signing out…' : 'Sign out'}</Text>
            </Button>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
