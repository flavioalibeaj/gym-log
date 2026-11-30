import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';

/** A settings sub-screen (under the stack header) that may show the keyboard. */
export function FormScreen({
  description,
  children,
}: PropsWithChildren<{ description?: string }>) {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerClassName="mx-auto w-full max-w-lg gap-5 px-5 py-6">
          {description ? (
            <Text variant="muted" className="text-base leading-6">
              {description}
            </Text>
          ) : null}
          <View className="gap-5">{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
