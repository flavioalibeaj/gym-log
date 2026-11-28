import { SafeAreaView } from 'react-native-safe-area-context';

import { Dashboard } from '@/features/dashboard/components/Dashboard';
import { toIsoDate } from '@/features/programs/schedule';

export default function HomeScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'left', 'right']}>
      <Dashboard today={toIsoDate(new Date())} />
    </SafeAreaView>
  );
}
