// Removing a version, a vehicle or a room type asks once more (CLAUDE.md: a delete asks first). Found in the F8 try-out
// (2026-11-25): on a saved one, Save moves up and the remove link sits where Save is on a new one, so one tap lost a
// filled-in room type. "Keep it" is the last button, where a second tap would land.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import { AppText, Button, Notice } from '../ui';
import { TextLink } from '../ui/detail';

export function RemoveAsk({
  label,
  question,
  onRemove,
}: {
  /** The link: "Remove this room type". */
  readonly label: string;
  /** The question once it is tapped: "Remove this room type from your listing?" */
  readonly question: string;
  readonly onRemove: () => void;
}) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <View style={styles.center}>
        <TextLink label={label} onPress={() => setAsking(true)} />
      </View>
    );
  }
  return (
    <Notice kind="attention">
      <AppText tone="onAttention">{question}</AppText>
      <View style={styles.buttons}>
        <Button kind="secondary" label={t('provider.form.removeYes')} onPress={onRemove} />
        <Button kind="outline" label={t('provider.form.removeNo')} onPress={() => setAsking(false)} />
      </View>
    </Notice>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  buttons: { gap: space['3'], marginTop: space['3'] },
});
