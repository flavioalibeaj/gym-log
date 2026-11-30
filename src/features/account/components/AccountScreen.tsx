import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { SignOutButton } from '@/features/account/components/SignOutButton';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { InfoRow, LinkRow, SettingsSection } from '@/features/profile/components/SettingRows';

/** Settings → Account: email, change password / email, log out, delete account. */
export function AccountScreen() {
  const { user } = useAuth();

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-6 px-4 py-6">
      <SettingsSection title="Signed in as">
        <InfoRow label="Email" value={user?.email ?? 'Unknown'} />
      </SettingsSection>

      <SettingsSection title="Security">
        <LinkRow label="Change password" onPress={() => router.push('/settings/change-password')} />
        <LinkRow label="Change email" onPress={() => router.push('/settings/change-email')} />
      </SettingsSection>

      <SignOutButton />

      <View className="gap-2">
        <SettingsSection title="Danger zone">
          <LinkRow
            label="Delete account"
            description="Permanently deletes your account and all your data."
            destructive
            onPress={() => router.push('/settings/delete-account')}
          />
        </SettingsSection>
      </View>
    </ScrollView>
  );
}
