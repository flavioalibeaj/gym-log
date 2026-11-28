import { useLocalSearchParams } from 'expo-router';

import { ExerciseSlotEditor } from '@/features/programs/components/ExerciseSlotForm';
import { NotFoundView } from '@/features/programs/components/StateViews';
import { slotRefSchema } from '@/features/programs/schemas';

export default function SlotScreen() {
  const params = slotRefSchema.safeParse(useLocalSearchParams());
  if (!params.success) return <NotFoundView message="This exercise isn't in the day anymore." />;
  return <ExerciseSlotEditor slotRef={params.data} />;
}
