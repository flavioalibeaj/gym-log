import { queryOptions, useQuery } from '@tanstack/react-query';

import { DEFAULT_PROFILE, profileService, type Profile } from '@/features/profile/api';

export const profileKeys = {
  all: ['profile'] as const,
  detail: () => [...profileKeys.all, 'detail'] as const,
};

export const profileQuery = () =>
  queryOptions({
    queryKey: profileKeys.detail(),
    queryFn: () => profileService.getProfile(),
  });

/**
 * The user's workout settings. Falls back to the defaults while loading or
 * when they can't be loaded, so the workout screen never waits on the network.
 */
export function useProfile(): Profile {
  const { data } = useQuery(profileQuery());
  return data ?? DEFAULT_PROFILE;
}
