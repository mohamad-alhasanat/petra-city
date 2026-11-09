// The provider's business profile and where it stands (B3), read each time a Provider Mode screen that shows it opens:
// Mohamad's decision may arrive while the screen is away. Null while it loads or when it cannot be read (offline):
// the screens then simply leave the profile out.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import type { ProviderProfileView } from '@petra-city/shared';
import { useAccount } from '../account/AccountProvider';

export function useProviderProfile(): ProviderProfileView | null {
  const { authed } = useAccount();
  const [profile, setProfile] = useState<ProviderProfileView | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      authed<ProviderProfileView>('/account/provider/profile').then(
        (p) => active && setProfile(p),
        () => undefined,
      );
      return () => {
        active = false;
      };
    }, [authed]),
  );
  return profile;
}
