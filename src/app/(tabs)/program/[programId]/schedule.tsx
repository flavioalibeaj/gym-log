import { useLocalSearchParams } from 'expo-router';

import { WithProgram } from '@/features/programs/components/Loaders';
import { ScheduleForm } from '@/features/programs/components/ScheduleForm';

export default function ScheduleScreen() {
  const { programId } = useLocalSearchParams();
  return <WithProgram id={programId}>{(program) => <ScheduleForm program={program} />}</WithProgram>;
}
