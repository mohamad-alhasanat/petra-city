// "Not in the list? Add it" (Part 4, Q143 A; the canvas approved 2026-11-16): a provider types a choice their list
// lacks (a type, something the price includes, a language). It is chosen on their listing at once and waits for Petra
// City's review; other providers can choose it once Petra City approves it. No phone numbers, links or emails (Q89).
import { Clock, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { fieldText, formText } from '../account/errors';
import { useTheme } from '../theme';
import { AppText, Button } from '../ui';
import { TextLink } from '../ui/detail';
import { Problem, TextField } from '../ui/form';

export function AddOwnOption({
  shape,
  fieldLabel,
  onAdd,
}: {
  /** A row ending a list of one choice, or a chip ending a list of several. */
  shape: 'row' | 'chip';
  /** What the box is called ("Your own type"). */
  fieldLabel: string;
  /** Adds the words and chooses the option on the listing; throws the API's refusal. */
  onAdd: (words: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (!open) {
    return (
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        style={({ pressed }) => [
          shape === 'row' ? styles.row : styles.chip,
          { borderColor: colors.highlight },
          pressed && styles.pressed,
        ]}
      >
        <Plus color={colors.highlight} size={shape === 'row' ? 20 : 16} strokeWidth={2} />
        <AppText variant="strong" style={{ color: colors.highlight }}>
          {shape === 'row' ? t('provider.form.addOwn.open') : t('provider.form.addOwn.chip')}
        </AppText>
      </Pressable>
    );
  }

  async function add() {
    const text = words.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onAdd(text);
      setWords('');
      setOpen(false);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const boxProblem = fieldText(t, error, 'label');
  return (
    <View style={[styles.box, { borderColor: colors.highlight, backgroundColor: colors.surface }]}>
      <TextField
        label={fieldLabel}
        hint={t('provider.form.addOwn.hint')}
        value={words}
        onChangeText={(text) => {
          setWords(text);
          setError(null);
        }}
        autoFocus
        maxLength={80}
        returnKeyType="done"
        onSubmitEditing={() => void add()}
        error={boxProblem ?? null}
      />
      <Problem text={boxProblem ? null : formText(t, error, ['label'])} />
      <View style={styles.actions}>
        <View style={styles.add}>
          <Button
            kind="outline"
            label={busy ? t('provider.form.addOwn.adding') : t('provider.form.addOwn.add')}
            disabled={busy || words.trim() === ''}
            onPress={() => void add()}
          />
        </View>
        <TextLink
          label={t('provider.form.addOwn.cancel')}
          onPress={() => {
            setOpen(false);
            setWords('');
            setError(null);
          }}
        />
      </View>
    </View>
  );
}

/** Under a list: which of the chosen are the provider's own, waiting for Petra City's review (Part 4). */
export function WaitingNote({ labels }: { labels: readonly string[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (labels.length === 0) return null;
  return (
    <View style={styles.note}>
      <Clock color={colors.highlight} size={18} strokeWidth={2} />
      <AppText variant="small" tone="text" style={styles.noteText}>
        {t('provider.form.addOwn.waiting', { count: labels.length, labels: labels.join(', ') })}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    paddingHorizontal: space['4'],
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  chip: {
    minHeight: touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['1'],
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  box: { width: '100%', gap: space['2'], padding: space['4'], borderRadius: radius.lg, borderWidth: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space['4'] },
  add: { flex: 1 },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space['2'],
    marginTop: -space['3'],
    marginBottom: space['4'],
  },
  noteText: { flex: 1 },
  pressed: { opacity: 0.85 },
});
