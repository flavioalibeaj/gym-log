import { Stack, useLocalSearchParams } from 'expo-router';

import { WithProgram } from '@/features/programs/components/Loaders';
import { ProgramView } from '@/features/programs/components/ProgramView';

export default function ProgramDetailScreen() {
  const { programId } = useLocalSearchParams();
  return (
    <WithProgram id={programId}>
      {(program) => (
        <ProgramView program={program} header={<Stack.Screen options={{ title: program.name }} />} />
      )}
    </WithProgram>
  );
}
