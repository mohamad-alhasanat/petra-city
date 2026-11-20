// Become a provider, step 4 of 5: licence documents (Stage F6, Q206; canvas board 1, approved 2026-11-20). Tour guides,
// drivers and places to stay add a photo of each licence document Petra City asks for; Restaurants and Things To Do
// may skip it. The photos stay on the phone until the application is sent, then go one by one (a failed one can be
// sent again). Each takes its type from Petra City's Document types list, when it has any (Q202).
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { MAX_DOCUMENTS, needsDocuments, radius, space } from '@petra-city/shared';
import type { OptionView, ProviderCategory } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText, Button, Card, layout } from '../ui';
import { TextLink } from '../ui/detail';
import { Problem } from '../ui/form';
import { Chips } from '../ui/lists';
import { pickDocumentPhoto } from './documents';
import type { PhotoSource } from './documents';

/** A photo on the phone, waiting for the application to be sent. */
export interface LocalDocument {
  readonly key: string;
  readonly uri: string;
  readonly type: string | null;
}

/** A photo's thumbnail: enough to recognise it. */
const THUMB = space['16'];

export function ApplyDocuments({
  category,
  photos,
  onChange,
  types,
  earlier,
}: {
  category: ProviderCategory | null;
  photos: readonly LocalDocument[];
  onChange: (photos: LocalDocument[]) => void;
  /** Petra City's Document types list (empty: no type is asked). */
  types: readonly OptionView[];
  /** Documents sent with an earlier application, still kept (a refused applicant applying again). */
  earlier: number;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [problem, setProblem] = useState<string | null>(null);
  const required = category !== null && needsDocuments(category);
  const full = photos.length + earlier >= MAX_DOCUMENTS;

  async function add(source: PhotoSource) {
    setProblem(null);
    try {
      const picked = await pickDocumentPhoto(source);
      if (picked) onChange([...photos, { key: picked.uri, uri: picked.uri, type: null }]);
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setProblem(
        code === 'camera_denied'
          ? t('documents.addScreen.cameraDenied')
          : code === 'photo_too_big'
            ? t('documents.addScreen.tooBig')
            : t('documents.addScreen.unreadable'),
      );
    }
  }

  return (
    <View>
      <AppText tone="muted" style={layout.gapBelow}>
        {required ? t('documents.apply.intro') : t('documents.apply.optional')}
      </AppText>
      <AppText variant="small" tone="muted" style={layout.gapBelow}>
        {t('documents.apply.private')}
      </AppText>
      {earlier > 0 && <AppText style={layout.gapBelow}>{t('documents.apply.earlier', { count: earlier })}</AppText>}

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('documents.apply.yours')}
      </AppText>
      {photos.length === 0 ? (
        <AppText tone="muted">{t('documents.apply.none')}</AppText>
      ) : (
        <View style={layout.gap}>
          {photos.map((photo, i) => (
            <Card key={photo.key}>
              <View style={styles.row}>
                <Image
                  source={{ uri: photo.uri }}
                  style={[styles.thumb, { backgroundColor: colors.bg }]}
                  contentFit="cover"
                  accessibilityLabel={t('documents.apply.photo', { n: i + 1 })}
                />
                <View style={styles.grow}>
                  <AppText variant="strong" tone="text">
                    {types.find((o) => o.value === photo.type)?.label ?? t('documents.apply.photo', { n: i + 1 })}
                  </AppText>
                  <TextLink
                    label={t('documents.apply.remove')}
                    onPress={() => onChange(photos.filter((p) => p.key !== photo.key))}
                  />
                </View>
              </View>
              {types.length > 0 && (
                <View style={styles.types}>
                  <AppText variant="small" tone="muted">
                    {t('documents.apply.typeOf')}
                  </AppText>
                  <Chips
                    items={types.map((o) => ({ key: o.value, label: o.label }))}
                    selected={photo.type ?? ''}
                    onSelect={(type) => onChange(photos.map((p) => (p.key === photo.key ? { ...p, type } : p)))}
                  />
                </View>
              )}
            </Card>
          ))}
        </View>
      )}

      <View style={styles.pickers}>
        <View style={styles.grow}>
          <Button
            kind="outline"
            label={t('documents.addScreen.camera')}
            onPress={() => void add('camera')}
            disabled={full}
          />
        </View>
        <View style={styles.grow}>
          <Button
            kind="outline"
            label={t('documents.addScreen.library')}
            onPress={() => void add('library')}
            disabled={full}
          />
        </View>
      </View>
      <Problem text={problem} />
      <AppText variant="small" tone="muted" style={layout.gapBelow}>
        {t('documents.apply.hint')}
      </AppText>
      <Card style={styles.which}>
        <AppText variant="strong" tone="text">
          {t('documents.apply.whichTitle')}
        </AppText>
        <AppText tone="muted" style={styles.gap}>
          {t('documents.apply.which')}
        </AppText>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { marginTop: space['4'], marginBottom: space['3'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.lg },
  grow: { flex: 1 },
  types: { marginTop: space['3'], gap: space['2'] },
  pickers: { flexDirection: 'row', gap: space['3'], marginTop: space['4'], marginBottom: space['2'] },
  which: { marginTop: space['4'] },
  gap: { marginTop: space['2'] },
});
