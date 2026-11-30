import { router } from 'expo-router';

import { ProgramHistory } from '@/features/history/components/ProgramHistory';

export default function ProgramHistoryScreen() {
  return (
    <ProgramHistory
      onOpen={(programId) => router.dismissTo({ pathname: '/history', params: { programId } })}
    />
  );
}
