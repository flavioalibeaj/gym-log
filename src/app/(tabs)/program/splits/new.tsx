import { router } from 'expo-router';

import { EMPTY_SPLIT_FORM, SplitForm } from '@/features/programs/components/SimpleForms';
import { useCreateSplit } from '@/features/programs/queries';

export default function NewSplitScreen() {
  const create = useCreateSplit();

  return (
    <SplitForm
      defaultValues={EMPTY_SPLIT_FORM}
      submitLabel="Create split"
      fallbackError="Unable to create the split. Try again."
      onSubmit={async (values) => {
        const templateId = await create.mutateAsync({
          name: values.name,
          description: values.description,
          defaultWeeks: Number(values.defaultWeeks),
        });
        router.replace({ pathname: '/program/splits/[templateId]/edit', params: { templateId } });
      }}
    />
  );
}
