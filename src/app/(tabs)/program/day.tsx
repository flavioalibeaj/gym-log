import { useLocalSearchParams } from 'expo-router';

import { DayEditor } from '@/features/programs/components/DayEditor';
import { NotFoundView } from '@/features/programs/components/StateViews';
import { dayRefSchema } from '@/features/programs/schemas';

export default function DayScreen() {
  const params = dayRefSchema.safeParse(useLocalSearchParams());
  if (!params.success) return <NotFoundView message="This day doesn't exist anymore." />;
  return <DayEditor dayRef={params.data} />;
}
