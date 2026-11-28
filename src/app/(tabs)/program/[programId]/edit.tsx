import { router, useLocalSearchParams } from 'expo-router';

import type { Program } from '@/features/programs/api';
import { WithProgram } from '@/features/programs/components/Loaders';
import { ProgramDetailsForm } from '@/features/programs/components/SimpleForms';
import { useUpdateProgramDetails } from '@/features/programs/queries';

export default function EditProgramScreen() {
  const { programId } = useLocalSearchParams();
  return <WithProgram id={programId}>{(program) => <EditProgram program={program} />}</WithProgram>;
}

function EditProgram({ program }: { program: Program }) {
  const update = useUpdateProgramDetails(program.id);
  return (
    <ProgramDetailsForm
      defaultValues={{ name: program.name, notes: program.notes ?? '' }}
      fallbackError="Unable to save the program. Try again."
      onSubmit={async (values) => {
        await update.mutateAsync(values);
        router.back();
      }}
    />
  );
}
