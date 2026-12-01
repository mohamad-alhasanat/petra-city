// Contact details on a booking (C4; Mohamad 2026-11-29, Q262–Q266; canvas boards 8 and 9): once the provider has
// confirmed and the free cancellation has ended (at confirmation for a non-refundable booking, or one made after that
// time), the visitor and the provider see each other's name and phone, with Call and WhatsApp, until 3 days after the
// service ends; hidden at once when the booking is cancelled. Before that, questions go through Petra City.
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import type { BookingContactView, BookingStatus } from '@petra-city/shared';
import { AppText, Button, Card } from '../ui';
import { momentWords } from './parts';

/** Calls a phone in international form. */
export const callPhone = (phone: string) => void Linking.openURL(`tel:${phone}`);
/** Opens WhatsApp with a phone in international form (its digits, without the +). */
export const whatsAppPhone = (phone: string) => void Linking.openURL(`https://wa.me/${phone.replace(/\D/g, '')}`);

/**
 * Whether a booking shows its contact-details card at all: still on, made after contact details (a booking kept on the
 * phone by an earlier app has none), and not yet closed.
 */
function cardShown(
  status: BookingStatus,
  contacts: BookingContactView | null | undefined,
  now: Date,
): contacts is BookingContactView {
  if (status !== 'waiting' && status !== 'confirmed' && status !== 'checked_in') return false;
  return !!contacts && contacts.closes_at !== null && now.getTime() < Date.parse(contacts.closes_at);
}

/**
 * The card on a booking: for the visitor, the provider's (`otherName`: the business); for the provider, the visitor's.
 * Nothing on a booking made before contact details, a cancelled one, or once they have closed.
 */
export function ContactCard({
  side,
  status,
  contacts,
  otherName,
  freeUntil,
  now,
}: {
  side: 'visitor' | 'provider';
  status: BookingStatus;
  contacts: BookingContactView | null | undefined;
  otherName: string;
  /** The booking's free cancellation end (null: none, or non-refundable): they open then, once confirmed. */
  freeUntil: string | null;
  now: Date;
}) {
  const { t } = useTranslation();
  if (!cardShown(status, contacts, now)) return null;
  const title = side === 'visitor' ? t('contacts.title') : t('contacts.visitorTitle');
  const shown = contacts.contact;
  if (shown) {
    return (
      <Card>
        <AppText variant="strong" tone="text">
          {title}
        </AppText>
        <AppText variant="title" tone="text" style={styles.name}>
          {shown.name || otherName}
        </AppText>
        <AppText variant="body" tone="muted">
          {shown.phone}
        </AppText>
        <View style={styles.buttons}>
          <View style={styles.grow}>
            <Button label={t('contacts.call')} onPress={() => callPhone(shown.phone)} />
          </View>
          <View style={styles.grow}>
            <Button label={t('contacts.whatsapp')} kind="outline" onPress={() => whatsAppPhone(shown.phone)} />
          </View>
        </View>
        {side === 'visitor' && (
          <AppText variant="small" tone="muted">
            {t('contacts.theySee')}
          </AppText>
        )}
        {contacts.closes_at && (
          <AppText variant="small" tone="muted">
            {side === 'visitor'
              ? t('contacts.until', { date: momentWords(contacts.closes_at) })
              : t('contacts.providerUntil', { date: momentWords(contacts.closes_at) })}
          </AppText>
        )}
      </Card>
    );
  }
  // Not shown yet: when they open, or once the provider confirms; open but the provider has no phone yet (Q263).
  const opens = contacts.opens_at;
  const open = opens !== null && Date.parse(opens) <= now.getTime();
  // Not confirmed yet: they open at confirmation, or when the free cancellation ends if that is later.
  const later = opens === null && freeUntil !== null && Date.parse(freeUntil) > now.getTime() ? freeUntil : null;
  const words =
    side === 'visitor'
      ? open
        ? t('contacts.noPhone')
        : opens
          ? t('contacts.visitorFrom', { date: momentWords(opens), name: otherName })
          : later
            ? t('contacts.visitorFromConfirm', { date: momentWords(later), name: otherName })
            : t('contacts.visitorOnConfirm', { name: otherName })
      : open
        ? null
        : opens
          ? t('contacts.providerFrom', { date: momentWords(opens) })
          : later
            ? t('contacts.providerFromConfirm', { date: momentWords(later) })
            : t('contacts.providerOnConfirm');
  if (!words) return null;
  return (
    <Card>
      <AppText variant="strong" tone="text">
        {title}
      </AppText>
      <AppText variant="body" tone="muted">
        {words}
      </AppText>
      {side === 'visitor' && !open && (
        <AppText variant="small" tone="muted">
          {t('contacts.beforeHint')}
        </AppText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  name: { marginTop: space['2'] },
  buttons: { flexDirection: 'row', gap: space['3'], marginVertical: space['3'] },
  grow: { flex: 1 },
});
