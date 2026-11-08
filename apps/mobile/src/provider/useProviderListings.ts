// The provider's listings and offers (GET /account/listings), loaded each time a Provider Mode screen opens: Mohamad's
// decisions arrive while the screen is away. Needs a connection.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import type { ProviderListings } from '@petra-city/shared';
import { useAccount } from '../account/AccountProvider';

export function useProviderListings() {
  const { authed } = useAccount();
  const [data, setData] = useState<ProviderListings | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await authed<ProviderListings>('/account/listings'));
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [authed]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return { data, error, loading, reload: load };
}
