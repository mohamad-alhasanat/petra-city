// The app's inbox and Provider updates (B4, Mohamad 2026-11-09; the canvas's Notifications and Provider updates
// screens, T10 and D4). No push notifications and no Firebase (Q98): the app reads the inbox when it opens the Account
// tab or Today, and every decision also goes by email as before. An update Mohamad writes in the dashboard reaches the
// providers he chooses on Today, in Notifications and by email (Q100).
import { z } from 'zod';
import { IdSchema, PROVIDER_CATEGORIES } from './model.ts';
import type { NotificationKind, NotificationTarget, ProviderCategory } from './model.ts';

/** How many notifications the inbox shows, newest first. */
export const NOTIFICATIONS_SHOWN = 100;

/** One notification as the app shows it; its words come from its kind (the app's i18n). */
export interface AccountNotificationView {
  readonly id: string;
  readonly kind: NotificationKind;
  readonly subject: string | null;
  readonly note: string | null;
  readonly target_type: NotificationTarget | null;
  readonly target_id: string | null;
  readonly created_at: string;
  readonly read: boolean;
}

/** GET /account/notifications: the newest notifications, and how many are not read yet. */
export interface NotificationsView {
  readonly items: readonly AccountNotificationView[];
  readonly unread: number;
}

/** POST /account/notifications/read: these as read, or all of them when no ids are given. */
export const ReadNotificationsRequestSchema = z.strictObject({
  ids: z.array(IdSchema).max(NOTIFICATIONS_SHOWN).optional(),
});

/** A Provider update as Mohamad writes it: a short title, the message, and who sees it (all providers when empty). */
export const ProviderUpdateInputSchema = z.strictObject({
  title: z.string().trim().min(1, 'text_required').max(120, 'text_too_long'),
  message: z.string().trim().min(1, 'text_required').max(2000, 'text_too_long'),
  audience: z.array(z.enum(PROVIDER_CATEGORIES)).max(PROVIDER_CATEGORIES.length).default([]),
});
export type ProviderUpdateInput = z.infer<typeof ProviderUpdateInputSchema>;

/** An update in the dashboard's Sent list: who it was for, how many received it, and how many have seen it. */
export interface ProviderUpdateView {
  readonly id: string;
  readonly title: string;
  readonly message: string;
  readonly audience: readonly ProviderCategory[];
  readonly recipients: number;
  readonly seen: number;
  readonly created_at: string;
  readonly created_by_name: string | null;
}

/** GET /provider-updates: what was sent, newest first, and how many approved providers each category has now. */
export interface ProviderUpdatesView {
  readonly items: readonly ProviderUpdateView[];
  readonly providers: Readonly<Record<ProviderCategory, number>>;
}

/** GET /account/updates/:id: an update the signed-in provider received. */
export interface ProviderUpdateMessage {
  readonly id: string;
  readonly title: string;
  readonly message: string;
  readonly created_at: string;
}

/** The approved providers an update reaches: every one when no category is chosen. */
export const updateReaches = (audience: readonly ProviderCategory[], category: ProviderCategory): boolean =>
  audience.length === 0 || audience.includes(category);
