// Provider Mode → Check in a visitor (C2.2, Mohamad 2026-11-10; the canvas's P9): the provider types the four characters
// after "PC-" that the visitor shows, or scans the visitor's QR code (Q117, in a build with the camera), and sees who
// it is: "Checked in · Sara M. · 2 guests", or why not (not their booking, waiting for their answer, cancelled, another
// day). Without signal it checks the code against the bookings this phone saved and sends the check-in later (Q118).
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { CircleAlert, CircleCheck, ScanLine } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { BOOKING_CODE_LETTERS, BOOKING_CODE_PATTERN, normalBookingCode, radius, space } from '@petra-city/shared';
import { clockWords, useCountWords, bookingWhen } from '../../src/bookings/parts';
import { bookingErrorText } from '../../src/bookings/providerParts';
import { providerStatus } from '../../src/bookings/providerRules';
import type { CheckInResult } from '../../src/bookings/providerStore';
import { useCheckIn } from '../../src/bookings/providerStore';
import { canScan, takeScanned } from '../../src/bookings/Scanner';
import { fontFamily, useTheme } from '../../src/theme';
import { AppText, Button, Card, Screen } from '../../src/ui';
import { Problem } from '../../src/ui/form';

const CODE_LENGTH = 4;

/** Only the characters a code can have (no 0, O, 1 or I), at most four, without the "PC-" the visitor may say. */
const codeLetters = (text: string): string =>
  text
    .toUpperCase()
    .replace(/^PC-?/, '')
    .split('')
    .filter((c) => BOOKING_CODE_LETTERS.includes(c))
    .join('')
    .slice(0, CODE_LENGTH);

export default function CheckIn() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const checkIn = useCheckIn();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [letters, setLetters] = useState('');
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const code = `PC-${letters}`;
  const ready = BOOKING_CODE_PATTERN.test(code);

  async function submit(which: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const done = await checkIn(which);
      setResult(done);
      // Ready for the next visitor.
      if (done.outcome === 'checked_in') setLetters('');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  // Back from Scan the QR code with a code: it is checked in at once (with the screen's latest submit).
  const latestSubmit = useRef(submit);
  latestSubmit.current = submit;
  useFocusEffect(
    useCallback(() => {
      const read = takeScanned();
      if (!read) return;
      const scannedCode = normalBookingCode(read);
      setLetters(scannedCode.slice(3));
      void latestSubmit.current(scannedCode);
    }, []),
  );

  return (
    <Screen
      footer={
        <Button
          label={busy ? t('common.wait') : t('checkIn.submit')}
          disabled={!ready || busy}
          onPress={() => void submit(code)}
        />
      }
    >
      <Stack.Screen options={{ title: t('checkIn.title') }} />
      <AppText tone="body">{canScan ? t('checkIn.intro') : t('checkIn.introType')}</AppText>

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('checkIn.codeTitle')}
      </AppText>
      <Pressable
        onPress={() => input.current?.focus()}
        accessibilityRole="none"
        importantForAccessibility="no-hide-descendants"
        style={styles.codeRow}
      >
        <AppText variant="display" tone="muted" style={styles.letter}>
          PC-
        </AppText>
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const filled = i < letters.length;
          const current = focused && i === Math.min(letters.length, CODE_LENGTH - 1);
          return (
            <View
              key={i}
              style={[
                styles.box,
                {
                  backgroundColor: colors.surface,
                  borderColor: filled || current ? colors.highlight : colors.border,
                },
              ]}
            >
              <AppText variant="display" tone="text" style={styles.letter}>
                {letters[i] ?? ''}
              </AppText>
            </View>
          );
        })}
      </Pressable>
      {/* One box for the four characters, read by screen readers; the boxes above only show them. */}
      <TextInput
        ref={input}
        value={letters}
        onChangeText={(text) => {
          setLetters(codeLetters(text));
          setResult(null);
          setError(null);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={t('checkIn.codeLabel')}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        maxLength={CODE_LENGTH + 3}
        returnKeyType="done"
        onSubmitEditing={() => ready && void submit(code)}
        autoFocus
        caretHidden
        style={styles.hiddenInput}
      />

      {canScan && (
        <Pressable
          onPress={() => router.push('/provider/scan')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.scan, { borderColor: colors.highlight }, pressed && styles.pressed]}
        >
          <ScanLine color={colors.highlight} size={20} strokeWidth={2} />
          <AppText variant="strong" tone="highlight">
            {t('checkIn.scan')}
          </AppText>
        </Pressable>
      )}

      <Problem text={error !== null ? bookingErrorText(t, error) : null} />
      {result && <ResultCard result={result} />}
    </Screen>
  );
}

/** What the check-in came to: who was checked in, or why not. */
function ResultCard({ result }: { result: CheckInResult }) {
  const { t } = useTranslation();
  const count = useCountWords();
  const router = useRouter();
  const { colors } = useTheme();
  const b = result.booking;
  const good = result.outcome === 'checked_in' || result.outcome === 'already';
  const title = t(`checkIn.outcome.${result.outcome}`, { day: b ? bookingWhen(t, b) : '' });
  return (
    <Card style={[styles.result, { borderColor: good ? colors.highlight : colors.attention }]}>
      <View style={styles.resultTop}>
        {good ? (
          <CircleCheck color={colors.highlight} size={28} strokeWidth={2} />
        ) : (
          <CircleAlert color={colors.attention} size={28} strokeWidth={2} />
        )}
        <View style={styles.grow}>
          <AppText variant="title" tone="text">
            {title}
          </AppText>
          {b && (
            <>
              <AppText variant="strong" tone="text">
                {[b.visitor, count(b)].filter(Boolean).join(' · ')}
              </AppText>
              <AppText tone="body">{`${b.listing_name} · ${bookingWhen(t, b)}`}</AppText>
              {good && b.checked_in_at && (
                <AppText variant="small" tone="muted">
                  {t('checkIn.at', { time: clockWords(b.checked_in_at) })}
                </AppText>
              )}
              {result.outcome === 'not_valid' && (
                <AppText variant="small" tone="muted">
                  {t(`providerBookings.status.${providerStatus(b, new Date())}`)}
                </AppText>
              )}
            </>
          )}
        </View>
      </View>
      {result.offline && result.outcome === 'checked_in' && (
        <AppText variant="small" tone="muted">
          {t('checkIn.offlineSaved')}
        </AppText>
      )}
      {b && (result.outcome === 'not_confirmed' || result.outcome === 'not_today') && (
        <Button
          kind="outline"
          label={t('checkIn.openBooking')}
          onPress={() => router.push({ pathname: '/provider/booking/[id]', params: { id: b.id } })}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  heading: { marginTop: space['6'], marginBottom: space['3'] },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  box: {
    width: space['12'],
    height: space['16'],
    borderRadius: radius.xl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: { fontFamily: fontFamily.uiSemiBold },
  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  scan: {
    marginTop: space['5'],
    minHeight: space['12'] + space['2'],
    borderRadius: radius.full,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['2'],
  },
  pressed: { opacity: 0.85 },
  result: { marginTop: space['6'], borderWidth: 1.5, gap: space['3'] },
  resultTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space['3'] },
  grow: { flex: 1, gap: space['1'] },
});
