import { useLocalSearchParams } from 'expo-router';

import { WithSplit } from '@/features/programs/components/Loaders';
import { SplitPreview } from '@/features/programs/components/SplitScreens';

export default function SplitScreen() {
  const { templateId } = useLocalSearchParams();
  return <WithSplit id={templateId}>{(split) => <SplitPreview split={split} />}</WithSplit>;
}
