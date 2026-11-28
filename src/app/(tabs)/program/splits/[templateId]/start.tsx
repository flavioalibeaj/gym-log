import { useLocalSearchParams } from 'expo-router';

import { WithSplit } from '@/features/programs/components/Loaders';
import { StartProgramForm } from '@/features/programs/components/StartProgramForm';

export default function StartProgramScreen() {
  const { templateId } = useLocalSearchParams();
  return <WithSplit id={templateId}>{(split) => <StartProgramForm split={split} />}</WithSplit>;
}
