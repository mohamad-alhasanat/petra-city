// The map's preview card (Mohamad, 2026-11-06): tapping a pin shows it in place of the filter pills. A wide picture
// with X (close, the pills come back) and the heart (save to My Trip) at the top, then the name, the category, the
// distance in a straight line when the visitor's position is known, and whether it is open now. Tapping the card opens
// the full page. Everything comes from the content on the phone: no invented hours; a provider's listing shows its
// visitors' rating from its third review (D1, Q124; Q65's "no ratings" was about ratings copied from other sites).
import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { openNow, radius, restaurantOf, space, touchTargetMin } from '@petra-city/shared';
import type { HoursInput } from '@petra-city/shared';
import type { ContentKind, ContentRecord } from '../content/db';
import { formatDistance } from '../content/text';
import { describeWhen } from '../content/when';
import { useTheme } from '../theme';
import { AppText, Button } from '../ui';
import { PictureView } from '../ui/categories';
import type { Picture } from '../ui/categories';
import { FavouriteButton } from '../ui/lists';
import { RatingLine } from '../reviews/parts';

/** "Open now · closes 18:00", "Closed now · opens 08:00", "Closed today"…; nothing when no hours are entered. */
export function OpenNowLine({ hours }: { hours: unknown }) {
  const { t } = useTranslation();
  const now = openNow(hours as HoursInput | null, new Date());
  switch (now.state) {
    case 'none':
      return null;
    case 'open':
      return (
        <AppText variant="small" tone="text">
          {t('map.card.openNow', { time: now.closes })}
        </AppText>
      );
    case 'opens_later':
      return (
        <AppText variant="small" tone="muted">
          {t('map.card.opensLater', { time: now.opens })}
        </AppText>
      );
    case 'closed_now':
      return (
        <AppText variant="small" tone="muted">
          {t('map.card.closedNow')}
        </AppText>
      );
    case 'closed_today':
      return (
        <AppText variant="small" tone="muted">
          {t('record.closedToday')}
        </AppText>
      );
    case 'unknown':
      return (
        <AppText variant="small" tone="muted">
          {t('record.unknownToday')}
        </AppText>
      );
  }
}

/** A round button on the card's picture: close, or the heart. */
function RoundButton({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.round, { backgroundColor: colors.surface, borderColor: colors.border }]}>{children}</View>
  );
}

export interface PreviewCardProps {
  readonly title: string;
  /** The category or kind, in words. */
  readonly label: string;
  readonly picture: Picture;
  /** Straight-line distance from the visitor, when their position is known. */
  readonly distanceM: number | null;
  /** The record, for its hours or dates; null for points of the path network. */
  readonly record: ContentRecord | null;
  readonly kind: ContentKind | 'nodes';
  /** Extra lines (a trail's length, the trail a viewpoint is on). */
  readonly details?: readonly string[];
  /** Saving to My Trip: the record's kind, or null when it cannot be saved (points of the path network). */
  readonly favourite: { readonly kind: ContentKind; readonly id: string } | null;
  readonly onClose: () => void;
  /** Opens the full page; null when there is none. */
  readonly onOpen: (() => void) | null;
  /** The route there (Go), for a point with no page of its own: a safe point (Q151 B, 2026-11-17). */
  readonly onGo?: (() => void) | null;
}

export function PreviewCard(props: PreviewCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { title, label, picture, distanceM, record, kind, details = [], favourite, onClose, onOpen, onGo } = props;
  // A restaurant's price level (Stage F10, canvas READ ME), after its kind.
  const level = kind === 'places' && record?.category === 'food' ? (restaurantOf(record)?.price_level ?? null) : null;
  const meta = [
    label,
    level ? t(`pages.restaurant.levels.${level}`) : null,
    distanceM === null ? null : t('map.card.away', { distance: formatDistance(distanceM) }),
  ]
    .filter(Boolean)
    .join(' · ');
  const buttons = (
    <View style={[styles.buttons, picture ? styles.overPicture : null]}>
      <RoundButton>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('map.close')}
          hitSlop={8}
          style={styles.press}
        >
          <X color={colors.text} size={22} strokeWidth={2} />
        </Pressable>
      </RoundButton>
      {favourite && (
        <RoundButton>
          <FavouriteButton kind={favourite.kind} id={favourite.id} />
        </RoundButton>
      )}
    </View>
  );
  return (
    <Pressable
      onPress={onOpen ?? undefined}
      disabled={!onOpen}
      accessibilityRole={onOpen ? 'button' : undefined}
      accessibilityLabel={onOpen ? t('map.card.open', { name: title }) : undefined}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && styles.pressed,
      ]}
    >
      {picture && (
        <View>
          <PictureView picture={picture} style={styles.picture} />
          {buttons}
        </View>
      )}
      {!picture && buttons}
      <View style={styles.body}>
        <AppText variant="title" tone="text" numberOfLines={2}>
          {title || label}
        </AppText>
        {meta !== '' && (
          <AppText variant="small" tone="highlight">
            {meta}
          </AppText>
        )}
        {record && (kind === 'places' || kind === 'activities' || kind === 'amenities') && (
          <RatingLine type={kind} id={record.id} short />
        )}
        {(kind === 'places' || kind === 'amenities') && <OpenNowLine hours={record?.hours} />}
        {kind === 'events' &&
          record &&
          describeWhen(record, t)
            .slice(0, 2)
            .map((line) => (
              <AppText key={line} variant="small" tone="muted">
                {line}
              </AppText>
            ))}
        {kind === 'activities' && typeof record?.provider === 'string' && (
          <AppText variant="small" tone="muted">
            {record.provider}
          </AppText>
        )}
        {details.map((line) => (
          <AppText key={line} variant="small" tone="muted">
            {line}
          </AppText>
        ))}
        {onGo && (
          <View style={styles.go}>
            <Button label={t('record.go')} onPress={onGo} />
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius['2xl'], borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  pressed: { opacity: 0.9 },
  go: { marginTop: space['2'] },
  picture: { width: '100%', aspectRatio: 2 },
  buttons: { flexDirection: 'row', gap: space['2'], paddingHorizontal: space['3'], paddingTop: space['3'] },
  overPicture: { position: 'absolute', top: 0, start: 0 },
  round: {
    width: touchTargetMin,
    height: touchTargetMin,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  press: { minWidth: touchTargetMin, minHeight: touchTargetMin, alignItems: 'center', justifyContent: 'center' },
  body: { padding: space['4'], gap: space['1'] },
});
