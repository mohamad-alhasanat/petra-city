// The signed-in account's inbox (B4, Mohamad 2026-11-09; Q98: no push notifications): read each time a screen that
// shows it opens (the Account tab, Today, Notifications), since nothing is pushed to the phone. Null for a guest, and
// while it loads. Needs a connection; without one the screens leave the inbox out or say why.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import type { NotificationsView } from '@petra-city/shared';
import { useAccount } from './AccountProvider';

export function useNotifications() {
  const { authed, state } = useAccount();
  const signedIn = state.status === 'signed_in';
  const [data, setData] = useState<NotificationsView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!signedIn) {
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setData(await authed<NotificationsView>('/account/notifications'));
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [authed, signedIn]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  /** These as read, or all of them; the screen shows it at once. */
  const markRead = useCallback(
    async (ids?: readonly string[]) => {
      const res = await authed<{ unread: number }>('/account/notifications/read', {
        method: 'POST',
        body: ids ? { ids } : {},
      });
      setData((current) =>
        current
          ? {
              unread: res.unread,
              items: current.items.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)),
            }
          : current,
      );
    },
    [authed],
  );

  return { data, error, loading, reload: load, markRead };
}
