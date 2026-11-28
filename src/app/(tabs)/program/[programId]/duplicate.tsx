import { router, useLocalSearchParams } from 'expo-router';

import type { Program } from '@/features/programs/api';
import { WithProgram } from '@/features/programs/components/Loaders';
import { DuplicateForm } from '@/features/programs/components/SimpleForms';
import { useDuplicateProgram } from '@/features/programs/queries';

export default function DuplicateProgramScreen() {
  const { programId } = useLocalSearchParams();
  return <WithProgram id={programId}>{(program) => <Duplicate program={program} />}</WithProgram>;
}

function Duplicate({ program }: { program: Program }) {
  const duplicate = useDuplicateProgram(program.id);
  return (
    <DuplicateForm
      defaultValues={{ name: `${program.name} (copy)`.slice(0, 100) }}
      fallbackError="Unable to save a copy. Try again."
      onSubmit={async (values) => {
        const programId = await duplicate.mutateAsync(values.name);
        router.replace({ pathname: '/program/[programId]', params: { programId } });
      }}
    />
  );
}
