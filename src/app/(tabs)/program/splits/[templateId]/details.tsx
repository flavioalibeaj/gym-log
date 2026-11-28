import { router, useLocalSearchParams } from 'expo-router';

import type { Split } from '@/features/programs/api';
import { WithSplit } from '@/features/programs/components/Loaders';
import { SplitForm } from '@/features/programs/components/SimpleForms';
import { useUpdateSplit } from '@/features/programs/queries';

export default function SplitDetailsScreen() {
  const { templateId } = useLocalSearchParams();
  return <WithSplit id={templateId}>{(split) => <Details split={split} />}</WithSplit>;
}

function Details({ split }: { split: Split }) {
  const update = useUpdateSplit(split.id);
  return (
    <SplitForm
      defaultValues={{
        name: split.name,
        description: split.description ?? '',
        defaultWeeks: String(split.default_weeks),
      }}
      submitLabel="Save"
      fallbackError="Unable to save the split. Try again."
      onSubmit={async (values) => {
        await update.mutateAsync({
          name: values.name,
          description: values.description,
          defaultWeeks: Number(values.defaultWeeks),
        });
        router.back();
      }}
    />
  );
}
