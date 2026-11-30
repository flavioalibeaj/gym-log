import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

type SheetProps = PropsWithChildren<{
  visible: boolean;
  title: string;
  onClose: () => void;
  /** Full height (lists) instead of fitting the content. */
  tall?: boolean;
}>;

/** A bottom sheet for the workout screen's dialogs. */
export function Sheet({ visible, title, onClose, tall, children }: SheetProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        className="flex-1 justify-end bg-black/50"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable
          className="flex-1"
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
        />
        <SafeAreaView
          accessibilityViewIsModal
          edges={['bottom']}
          className={cn('rounded-t-2xl border-t border-border bg-background', tall && 'h-[85%]')}>
          <View className="px-5 pt-5">
            <Text variant="h4" accessibilityRole="header">
              {title}
            </Text>
          </View>
          <View className={cn('gap-4 px-5 pb-5 pt-4', tall && 'flex-1 px-0 pb-0')}>{children}</View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
