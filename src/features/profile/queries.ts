import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/hooks/useAuth';
import {
  DEFAULT_PROFILE,
  profileService,
  type Profile,
  type ProfileUpdate,
} from '@/features/profile/api';
import { profileUpdateSchema, withUnitDefaults } from '@/features/profile/schemas';

export const profileKeys = {
  all: ['profile'] as const,
  detail: () => [...profileKeys.all, 'detail'] as const,
  update: () => [...profileKeys.all, 'update'] as const,
};

export const profileQuery = () =>
  queryOptions({
    queryKey: profileKeys.detail(),
    queryFn: () => profileService.getProfile(),
  });

/** The profile query itself, for screens that show loading and error states (Settings). */
export function useProfileQuery() {
  return useQuery(profileQuery());
}

/**
 * The user's settings. Falls back to the defaults while loading or
 * when they can't be loaded, so the workout screen never waits on the network.
 */
export function useProfile(): Profile {
  const { data } = useQuery(profileQuery());
  return data ?? DEFAULT_PROFILE;
}

/**
 * Saves one or more settings. The change shows right away (optimistic) and is
 * rolled back if saving fails. It runs even while offline, so it fails fast with
 * "You're offline" instead of waiting silently (settings aren't queued, SPEC 3.10).
 */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const key = profileKeys.detail();

  return useMutation({
    mutationKey: profileKeys.update(),
    networkMode: 'always',
    mutationFn: (change: ProfileUpdate) => {
      if (!user) throw new Error('Sign in to change your settings.');
      return profileService.updateProfile(user.id, profileUpdateSchema.parse(withUnitDefaults(change)));
    },
    onMutate: async (change: ProfileUpdate) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Profile>(key);
      if (previous) queryClient.setQueryData<Profile>(key, { ...previous, ...withUnitDefaults(change) });
      return { previous };
    },
    onError: (_error, _change, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    // Refetch once the last of several quick changes has settled, so an older
    // response never briefly undoes a newer optimistic change.
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: profileKeys.update() }) === 1) {
        return queryClient.invalidateQueries({ queryKey: profileKeys.all });
      }
    },
  });
}
