import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { Sheet } from '@/features/workout/components/Sheet';
import { setNoteFormSchema, type SetNoteFormValues } from '@/features/workout/schemas';

type SetNoteSheetProps = {
  title: string;
  note: string | null;
  onSave: (note: string | null) => void;
  onClose: () => void;
};

/** An optional note on one set. Saving an empty note removes it. */
export function SetNoteSheet({ title, note, onSave, onClose }: SetNoteSheetProps) {
  const { control, handleSubmit, formState } = useForm<SetNoteFormValues>({
    resolver: zodResolver(setNoteFormSchema),
    defaultValues: { note: note ?? '' },
  });

  const submit = handleSubmit((values) => {
    onSave(values.note || null);
    onClose();
  });

  return (
    <Sheet visible title={title} onClose={onClose}>
      <Controller
        control={control}
        name="note"
        render={({ field }) => (
          <Input
            accessibilityLabel="Set note"
            className="min-h-24 py-2"
            multiline
            textAlignVertical="top"
            placeholder="e.g. Grip slipped on the last rep"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            autoFocus
          />
        )}
      />
      {formState.errors.note ? (
        <Text className="text-sm text-destructive">{formState.errors.note.message}</Text>
      ) : null}
      <View className="flex-row gap-3">
        <Button
          variant="outline"
          className="min-h-11 flex-1"
          accessibilityLabel="Cancel"
          onPress={onClose}>
          <Text>Cancel</Text>
        </Button>
        <Button
          className="min-h-11 flex-1"
          accessibilityLabel="Save note"
          disabled={formState.isSubmitting}
          onPress={() => void submit()}>
          <Text>Save</Text>
        </Button>
      </View>
    </Sheet>
  );
}
