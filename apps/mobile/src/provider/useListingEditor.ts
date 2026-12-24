// A listing being written or changed (B1, 2026-11-09), for Add a listing and Change a listing: the saved listing (its
// revision and photos), the form as typed, the choice lists, and saving it as a draft or sending it for review.
// Needs a connection.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { OptionList, OptionLists, OptionView, ProviderListing, ProviderListings } from '@petra-city/shared';
import { useAccount } from '../account/AccountProvider';
import { AccountApiError } from '../account/api';
import { takePickedPin } from '../account/pin';
import {
  answersOf,
  draftFromListing,
  emptyDraft,
  inputFromDraft,
  withRoom,
  withSection,
  withVehicle,
  withVersion,
} from './draft';
import { takeSectionResult } from './menu';
import { takeRoomResult } from './rooms';
import type { ListingDraft, SetDraft } from './draft';
import { roundSpot, takePickedTrail, takeStopResult, withStop } from './tour';
import { takeVehicleResult } from './vehicles';
import { takeVersionResult } from './versions';

export function useListingEditor(id: string | undefined) {
  const { authed, state } = useAccount();
  const provider = state.status === 'signed_in' ? state.view.provider : null;
  const [existing, setExisting] = useState<ProviderListing | null>(null);
  const [form, setForm] = useState<ListingDraft>(() => emptyDraft(provider));
  const [loading, setLoading] = useState(Boolean(id));
  const [loadError, setLoadError] = useState<unknown>(null);
  const [lists, setLists] = useState<OptionLists | null>(null);

  const set: SetDraft = useCallback((key, value) => setForm((f) => ({ ...f, [key]: value })), []);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const all = await authed<ProviderListings>('/account/listings');
      const found = all.listings.find((l) => l.id === id);
      if (found) {
        setExisting(found);
        setForm(draftFromListing(found.listing));
      } else setLoadError(new AccountApiError(404, 'not_found'));
    } catch (e) {
      setLoadError(e);
    } finally {
      setLoading(false);
    }
  }, [authed, id]);
  useEffect(() => {
    void load();
  }, [load]);

  // The choice lists Mohamad keeps in the dashboard (Q88).
  const loadLists = useCallback(async () => {
    setLoadError(null);
    try {
      setLists((await authed<{ lists: OptionLists }>('/account/options')).lists);
    } catch (e) {
      setLoadError(e);
    }
  }, [authed]);
  useEffect(() => {
    void loadLists();
  }, [loadLists]);

  // Back from the map: the spot chosen there. A tour (Stage F3) or a Things To Do listing (Stage F4): its end's spot,
  // a stop written on its screen, the trail chosen from Petra City's trails, and where a Things To Do listing takes
  // place.
  const answers = answersOf(provider?.category);
  useFocusEffect(
    useCallback(() => {
      const picked = takePickedPin();
      if (picked) set('pin', picked);
      // A version written or removed on its own screen (Stage F5).
      const version = takeVersionResult();
      if (version) setForm((f) => withVersion(f, version.index, version.version));
      // A transport listing's vehicle written or removed on its own screen (Stage F7).
      const vehicle = takeVehicleResult();
      if (vehicle) setForm((f) => withVehicle(f, vehicle.index, vehicle.vehicle));
      // A place to stay's room type written or removed on its own screen (Stage F8).
      const room = takeRoomResult();
      if (room) setForm((f) => withRoom(f, room.index, room.room));
      // A restaurant's menu section written or removed on its own screen (Stage F10).
      const section = takeSectionResult();
      if (section) setForm((f) => withSection(f, section.index, section.section));
      const end = takePickedPin('tour_end');
      const venue = takePickedPin('venue');
      const stop = takeStopResult();
      const trail = takePickedTrail();
      if (!answers || !(end || venue || stop || trail)) return;
      setForm((f) => {
        const patch = {
          ...(end ? { end_location: roundSpot(end) } : {}),
          ...(stop ? { stops: withStop(f[answers].stops, stop.index, stop.stop) } : {}),
          ...(trail ? { trail_id: trail.id } : {}),
        };
        return answers === 'tour'
          ? { ...f, tour: { ...f.tour, ...patch } }
          : {
              ...f,
              experience: { ...f.experience, ...patch, ...(venue ? { venue_location: roundSpot(venue) } : {}) },
            };
      });
    }, [answers, set]),
  );

  /**
   * Saves the form as a draft, or sends it for review; the listing as saved comes back. A new one is made first. `draft`
   * saves another form than the one shown (a trip changed into routes, Stage H).
   */
  const save = useCallback(
    async (send: boolean, draft?: ListingDraft): Promise<ProviderListing> => {
      if (!provider) throw new AccountApiError(403, 'not_a_provider');
      const data = inputFromDraft(provider.category, draft ?? form);
      const saved = existing
        ? await authed<ProviderListing>(`/account/listings/${existing.type}/${existing.id}`, {
            method: 'POST',
            body: { revision: existing.revision, data, send },
          })
        : await authed<ProviderListing>('/account/listings', { method: 'POST', body: { data } });
      setExisting(saved);
      return saved;
    },
    [authed, existing, form, provider],
  );

  const retry = useCallback(() => {
    void load();
    void loadLists();
  }, [load, loadLists]);

  /** The provider's own option for a list (Part 4, Q143 A): made, or the one with the same words; the lists follow. */
  const addOption = useCallback(
    async (list: OptionList, words: string): Promise<OptionView> => {
      const res = await authed<{ option: OptionView; lists: OptionLists }>('/account/options', {
        method: 'POST',
        body: { list, label: words },
      });
      setLists(res.lists);
      return res.option;
    },
    [authed],
  );

  return {
    provider,
    existing,
    setExisting,
    form,
    set,
    setForm,
    lists,
    addOption,
    loading: loading || !lists,
    loadError,
    retry,
    save,
  };
}
