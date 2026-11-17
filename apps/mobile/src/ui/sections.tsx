// The lists inside each Explore category (Mohamad, 2026-11-06), in the app's current card layout: places as photo
// cards; Things To Do as today's events, the other events and experiences by kind (task 2.4); services by kind with
// their Lucide icon and today's hours.
import { useRouter } from 'expo-router';
import { Banknote, Bus, Cross, Droplets, Info, Pill, Siren, Toilet } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ACTIVITY_KINDS, AMENITY_TYPES, happensOn } from '@petra-city/shared';
import type { ContentRecord } from '../content/db';
import { useHosts } from '../content/hosts';
import { optionLabel, orderedValues, useOptionLabels } from '../content/options';
import { en } from '../content/text';
import { describeWhen } from '../content/when';
import { useTheme } from '../theme';
import { RatingLine } from '../reviews/parts';
import { AppText, Card, layout } from './index';
import { OpenLine, PlaceCard } from './lists';

export function PlaceList({ places }: { places: readonly ContentRecord[] }) {
  return (
    <View style={layout.gap}>
      {places.map((place) => (
        <PlaceCard key={place.id} place={place} />
      ))}
    </View>
  );
}

export function ThingsToDoList({
  activities,
  events,
}: {
  activities: readonly ContentRecord[];
  events: readonly ContentRecord[];
}) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const hosts = useHosts();
  const router = useRouter();
  const now = new Date();
  const today = events.filter((e) => happensOn(e, now));
  const others = events.filter((e) => !happensOn(e, now));
  const eventCard = (e: ContentRecord) => (
    <Card key={e.id} label={en(e.title)} onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })}>
      <AppText variant="strong" tone="text">
        {en(e.title)}
      </AppText>
      {describeWhen(e, t).map((line) => (
        <AppText key={line} tone="muted" variant="small">
          {line}
        </AppText>
      ))}
    </Card>
  );
  return (
    <View>
      {today.length > 0 && (
        <View style={layout.gap}>
          <AppText variant="title" tone="text">
            {t('experiences.today')}
          </AppText>
          {today.map(eventCard)}
        </View>
      )}
      {others.length > 0 && (
        <View style={[layout.section, layout.gap]}>
          <AppText variant="title" tone="text">
            {t('experiences.events')}
          </AppText>
          {others.map(eventCard)}
        </View>
      )}
      {orderedValues(
        labels,
        'activity_kind',
        activities.map((a) => String(a.kind)),
        ACTIVITY_KINDS,
      ).map((kind) => {
        const items = activities.filter((a) => a.kind === kind);
        if (items.length === 0) return null;
        return (
          <View key={kind} style={[layout.section, layout.gap]}>
            <AppText variant="title" tone="text">
              {optionLabel(labels, 'activity_kind', kind, t(`experiences.kinds.${kind}`, { defaultValue: kind }))}
            </AppText>
            {items.map((a) => (
              <ActivityCard key={a.id} activity={a} host={hostOf(hosts, a)} />
            ))}
          </View>
        );
      })}
    </View>
  );
}

/** Who hosts an experience or tour: their approved name (B3), or the provider written on the record. */
const hostOf = (hosts: ReturnType<typeof useHosts>, a: ContentRecord): string | null =>
  hosts.get(String(a.provider_id))?.name ?? (typeof a.provider === 'string' ? a.provider : null);

/** An experience or a tour as a card: its title, its rating and who hosts it; it opens its page (and Book). */
function ActivityCard({ activity: a, host }: { activity: ContentRecord; host: string | null }) {
  const router = useRouter();
  return (
    <Card label={en(a.title)} onPress={() => router.push({ pathname: '/experience/[id]', params: { id: a.id } })}>
      <AppText variant="strong" tone="text">
        {en(a.title)}
      </AppText>
      <RatingLine type="activities" id={a.id} short />
      {host && (
        <AppText tone="muted" variant="small">
          {host}
        </AppText>
      )}
    </Card>
  );
}

/**
 * Tour Guides (Q82, Q149): the tour guides' tours, as cards like Things To Do's experiences (one kind only, so no
 * headings).
 */
export function TourList({ tours }: { tours: readonly ContentRecord[] }) {
  const hosts = useHosts();
  return (
    <View style={layout.gap}>
      {tours.map((a) => (
        <ActivityCard key={a.id} activity={a} host={hostOf(hosts, a)} />
      ))}
    </View>
  );
}

const SERVICE_ICONS = {
  toilet: Toilet,
  water: Droplets,
  first_aid: Cross,
  atm: Banknote,
  pharmacy: Pill,
  transport: Bus,
  visitor_center: Info,
  sos: Siren,
} as const;

/**
 * Services by kind, with today's hours. `centres`: places marked visitor centre, listed with the visitor centres (Q69).
 */
export function ServiceList({
  services,
  centres = [],
}: {
  services: readonly ContentRecord[];
  centres?: readonly ContentRecord[];
}) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View>
      {AMENITY_TYPES.map((type, index) => {
        const items = services.filter((s) => s.type === type);
        const places = type === 'visitor_center' ? centres : [];
        if (items.length + places.length === 0) return null;
        const Icon = SERVICE_ICONS[type];
        return (
          <View key={type} style={[index > 0 ? layout.section : null, layout.gap]}>
            <View style={layout.row}>
              <Icon color={colors.highlight} size={22} strokeWidth={2} />
              <AppText variant="title" tone="text">
                {optionLabel(labels, 'amenity_type', type, t(`amenities.${type}`))}
              </AppText>
            </View>
            {items.map((s) => (
              <Card
                key={s.id}
                label={en(s.name)}
                onPress={() => router.push({ pathname: '/service/[id]', params: { id: s.id } })}
              >
                <AppText variant="strong" tone="text">
                  {en(s.name)}
                </AppText>
                <RatingLine type="amenities" id={s.id} short />
                <OpenLine hours={s.hours} />
              </Card>
            ))}
            {places.map((p) => (
              <Card
                key={p.id}
                label={en(p.name)}
                onPress={() => router.push({ pathname: '/place/[id]', params: { id: p.id } })}
              >
                <AppText variant="strong" tone="text">
                  {en(p.name)}
                </AppText>
                <OpenLine hours={p.hours} />
              </Card>
            ))}
          </View>
        );
      })}
    </View>
  );
}
