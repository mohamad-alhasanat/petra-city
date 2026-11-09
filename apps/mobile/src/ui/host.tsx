// The "Hosted by" card (B3, Mohamad 2026-11-09; Q95; the canvas's Business profile screen, P5): the provider's logo
// (or initials), their name and the languages they speak. On each of their listings it opens their page; in Provider
// Mode the same card is the preview of how visitors see it. No contact details (Q89).
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { radius, space } from '@petra-city/shared';
import type { TFunction } from 'i18next';
import { useHost } from '../content/hosts';
import { optionLabel, useOptionLabels } from '../content/options';
import type { OptionLabels } from '../content/options';
import { useTheme } from '../theme';
import { AppText, Card, MediaImage } from './index';
import { Monogram } from './rows';

/** "English", "English and Arabic", "English, Arabic and French", in the Languages list's words (Q88). */
export function languagesLine(t: TFunction, labels: OptionLabels, values: readonly string[]): string {
  const words = values.map((v) => optionLabel(labels, 'language', v, v));
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')}${t('host.and')}${words.at(-1)}`;
}

/** The card itself: `logo` is the provider's logo, or their initials when they have none. */
export function HostCardView({
  name,
  languages,
  logo,
  chevron = false,
}: {
  name: string;
  languages: string;
  logo: ReactNode | null;
  chevron?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {logo ?? <Monogram name={name} size={LOGO} square />}
      <View style={styles.text}>
        <AppText variant="small" tone="muted">
          {t('host.hostedBy')}
        </AppText>
        <AppText variant="strong" tone="text" numberOfLines={2}>
          {name}
        </AppText>
        {languages ? (
          <AppText variant="small" tone="muted">
            {t('host.speaks', { languages })}
          </AppText>
        ) : null}
      </View>
      {chevron && <ChevronRight color={colors.textMuted} size={20} strokeWidth={2} />}
    </View>
  );
}

/** On a listing's page: the provider's approved profile, opening their page. Nothing for Petra City's own listings. */
export function HostedBy({ providerId }: { providerId: unknown }) {
  const { t } = useTranslation();
  const router = useRouter();
  const labels = useOptionLabels();
  const host = useHost(providerId);
  if (!host) return null;
  const languages = languagesLine(t, labels, host.languages);
  return (
    <Card
      style={styles.card}
      label={`${t('host.hostedBy')} ${host.name}`}
      onPress={() => router.push({ pathname: '/host/[id]', params: { id: host.id } })}
    >
      <HostCardView
        name={host.name}
        languages={languages}
        logo={host.logo ? <MediaImage id={host.logo} alt={host.name} style={styles.logo} /> : null}
        chevron
      />
    </Card>
  );
}

const LOGO = space['12'] + space['1'];

export const hostStyles = StyleSheet.create({
  logo: { width: LOGO, height: LOGO, borderRadius: radius.lg },
});

const styles = StyleSheet.create({
  card: { marginTop: space['4'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space['4'] },
  text: { flex: 1, gap: space['1'] / 2 },
  logo: hostStyles.logo,
});
