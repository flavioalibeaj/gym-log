import { accountService } from '@/features/account/api';
import { authService } from '@/features/auth/api';
import { createTestSession, mockAuthProviderApi } from '@/features/auth/test-utils';
import { DEFAULT_PROFILE, profileService, type Profile } from '@/features/profile/api';

export { createTestQueryClient, createWrapper } from '@/features/auth/test-utils';
export { pressAlertButton, spyOnAlert } from '@/features/programs/test-utils';

export const TEST_EMAIL = 'me@example.com';

/** Signed-in auth plus the account and profile APIs, with sensible defaults. */
export function mockAccountApi({ profile = DEFAULT_PROFILE }: { profile?: Profile } = {}) {
  mockAuthProviderApi();
  jest.spyOn(authService, 'getSession').mockResolvedValue(createTestSession(TEST_EMAIL));

  // Saved changes show up in later loads, like the real table.
  let stored = profile;
  return {
    getProfile: jest.spyOn(profileService, 'getProfile').mockImplementation(async () => stored),
    updateProfile: jest
      .spyOn(profileService, 'updateProfile')
      .mockImplementation(async (_userId, change) => {
        stored = { ...stored, ...change };
        return stored;
      }),
    changePassword: jest.spyOn(accountService, 'changePassword').mockResolvedValue(),
    requestEmailChange: jest.spyOn(accountService, 'requestEmailChange').mockResolvedValue(),
    resendEmailChangeCode: jest.spyOn(accountService, 'resendEmailChangeCode').mockResolvedValue(),
    verifyEmailChange: jest.spyOn(accountService, 'verifyEmailChange').mockResolvedValue(),
    deleteAccount: jest.spyOn(accountService, 'deleteAccount').mockResolvedValue(),
    signOut: jest.spyOn(authService, 'signOut').mockResolvedValue(),
    signOutLocally: jest.spyOn(authService, 'signOutLocally').mockResolvedValue(),
  };
}
