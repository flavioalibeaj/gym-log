import { SafeAreaView } from 'react-native-safe-area-context';

import { SettingsScreen } from '@/features/profile/components/SettingsScreen';

export default function SettingsRoute() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'left', 'right']}>
      <SettingsScreen />
    </SafeAreaView>
  );
}
