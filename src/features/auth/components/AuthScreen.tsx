import type { PropsWithChildren, ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Text } from '@/components/ui/text';

type AuthScreenProps = PropsWithChildren<{
  title: string;
  description: string;
  footer?: ReactNode;
}>;

export function AuthScreen({ title, description, footer, children }: AuthScreenProps) {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="mx-auto min-h-full w-full max-w-lg justify-center gap-6 px-5 py-8">
          <View className="items-start gap-3">
            <Badge variant="secondary">
              <Text>Gym Log</Text>
            </Badge>
            <Text variant="h1" className="text-left text-3xl">
              {title}
            </Text>
            <Text variant="muted" className="text-base leading-6">
              {description}
            </Text>
          </View>

          <Card>
            <CardHeader className="pb-0">
              <CardTitle>{title}</CardTitle>
            </CardHeader>
            <CardContent className="gap-5">{children}</CardContent>
          </Card>

          {footer ? <View className="items-center">{footer}</View> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
