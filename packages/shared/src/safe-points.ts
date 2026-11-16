// The dashboard's Safe points page (Q139 A, Q22; Mohamad 2026-11-14/16): the safe points marked there (the
// `safe_points` content records) and the trails' points of type safe_high_ground (changed on their trails). The app's
// Safe points layer shows both.
import type { ContentStatus } from './model.ts';

/** A safe point marked on the page: a content record (draft → published). */
export interface SafePointView {
  readonly id: string;
  readonly name: string;
  readonly notes: string | null;
  readonly lng: number;
  readonly lat: number;
  readonly photo_media_id: string | null;
  readonly status: ContentStatus;
  /** In the app now: it has a published copy (its changes may wait as a draft, Q55). */
  readonly live: boolean;
  readonly revision: number;
  readonly updated_at: string;
}

/** A trail's point of type safe_high_ground, with the trails that use it. */
export interface TrailSafePointView {
  readonly id: string;
  readonly name: string | null;
  readonly lng: number;
  readonly lat: number;
  readonly trails: readonly { readonly id: string; readonly name: string }[];
}

/** GET /safe-points. */
export interface SafePointsView {
  readonly points: readonly SafePointView[];
  readonly on_trails: readonly TrailSafePointView[];
}
