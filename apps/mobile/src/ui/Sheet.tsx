// A sheet from the bottom of the screen (Stage F1: Filters and Sort, canvas screens 4 and 5): the screen dimmed behind
// it (a tap there closes it), its title with Close, its content scrolling, and an optional footer within thumb reach.
// Plain React Native (Modal): no new library.
import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText } from './index';

export function Sheet({
  visible,
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.wrap}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderColor: colors.border, paddingBottom: footer ? 0 : insets.bottom },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.header}>
            <View style={styles.titles}>
              <AppText variant="title" tone="text" header>
                {title}
              </AppText>
              {subtitle ? (
                <AppText variant="small" tone="muted">
                  {subtitle}
                </AppText>
              ) : null}
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}
            >
              <X color={colors.highlight} size={24} strokeWidth={2} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? (
            <View
              style={[
                styles.footer,
                { borderTopColor: colors.border, paddingBottom: space['3'] + Math.max(insets.bottom, space['2']) },
              ]}
            >
              {footer}
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '88%',
    borderTopStartRadius: radius['3xl'],
    borderTopEndRadius: radius['3xl'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  handle: {
    alignSelf: 'center',
    width: space['10'],
    height: space['1'],
    borderRadius: radius.full,
    marginTop: space['2'],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingStart: space['5'],
    paddingEnd: space['2'],
    paddingTop: space['2'],
    paddingBottom: space['2'],
  },
  titles: { flex: 1, gap: space['1'] / 2 },
  close: { minWidth: touchTargetMin, minHeight: touchTargetMin, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  body: { paddingHorizontal: space['5'], paddingBottom: space['5'] },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['5'],
    paddingTop: space['3'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
