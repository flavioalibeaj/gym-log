import { useLocalSearchParams } from 'expo-router';

import { WithSplit } from '@/features/programs/components/Loaders';
import { SplitBuilder } from '@/features/programs/components/SplitScreens';
import { NotFoundView } from '@/features/programs/components/StateViews';

export default function EditSplitScreen() {
  const { templateId } = useLocalSearchParams();
  return (
    <WithSplit id={templateId}>
      {(split) =>
        split.user_id === null ? (
          <NotFoundView message="Premade splits can't be changed. Start one to customize your copy." />
        ) : (
          <SplitBuilder split={split} />
        )
      }
    </WithSplit>
  );
}
