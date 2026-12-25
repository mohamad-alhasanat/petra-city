// The app's building blocks (task 2.1). Colours, spacing and radii come only from the design tokens (brand/tokens.json
// via @petra-city/shared); type sizes are set once here. Touch targets are at least 44 pt (BRAND.md).
import { Image } from 'expo-image';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { BottomTabBarHeightContext } from 'expo-router/tabs';
import { createContext, useCallback, useContext, useRef } from 'react';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ImageStyle, ScrollViewInstance, StyleProp, TextStyle, ViewInstance, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { mediaFile } from '../content/db';
import { useQuery } from '../content/ContentProvider';
import { fontFamily, useTheme } from '../theme';

/** The type scale, in one place. */
export const typeScale = {
  display: { fontFamily: fontFamily.display, fontSize: 30, lineHeight: 36 },
  title: { fontFamily: fontFamily.display, fontSize: 20, lineHeight: 26 },
  eyebrow: {
    fontFamily: fontFamily.uiSemiBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  body: { fontFamily: fontFamily.ui, fontSize: 16, lineHeight: 24 },
  strong: { fontFamily: fontFamily.uiSemiBold, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: fontFamily.ui, fontSize: 13, lineHeight: 18 },
  /** A switch of four or more choices (Fitness; how visitors take part): one size for every label, as on the canvas. */
  segment: { fontFamily: fontFamily.uiSemiBold, fontSize: 14, lineHeight: 20 },
  button: { fontFamily: fontFamily.uiSemiBold, fontSize: 17, lineHeight: 22 },
} as const satisfies Record<string, TextStyle>;

type Tone = 'text' | 'body' | 'muted' | 'highlight' | 'onAttention';

export function AppText({
  variant = 'body',
  tone = 'body',
  style,
  children,
  numberOfLines,
  fit,
  header,
}: {
  variant?: keyof typeof typeScale;
  tone?: Tone;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  numberOfLines?: number;
  /** Shrinks the text (down to 70%) to fit on its lines, instead of wrapping or cutting it (a segment's label). */
  fit?: boolean;
  /** A heading, for screen readers (a sheet's title, a section's). */
  header?: boolean;
}) {
  const { colors } = useTheme();
  const color = {
    text: colors.text,
    body: colors.textBody,
    muted: colors.textMuted,
    highlight: colors.highlight,
    onAttention: colors.onAttention,
  }[tone];
  return (
    <Text
      style={[typeScale[variant], { color }, style]}
      numberOfLines={numberOfLines}
      adjustsFontSizeToFit={fit}
      minimumFontScale={fit ? 0.7 : undefined}
      accessibilityRole={header ? 'header' : undefined}
    >
      {children}
    </Text>
  );
}

/**
 * How far below the window's top a screen's body starts: its header's height, or 0 without one. React Native measures
 * the keyboard's push from the top of the view's parent, so a KeyboardAvoidingView under a header takes this as its
 * offset, or what sits at the bottom (a footer, a Save button) stays under the keyboard by the header's height (H1
 * try-out, 2026-12-24, a 360×800 phone).
 */
export function useKeyboardOffset(): number {
  return useContext(HeaderHeightContext) ?? 0;
}

/**
 * A scrolling screen with its title. `footer` stays at the bottom, within thumb reach (the one primary action).
 * `hero`: a full-width picture across the top that carries the screen's title (Account); the content starts just over
 * its lower edge. `keepPosition`: what is in view stays where it is when something above it grows or shrinks (a form
 * whose quality card changes as it is filled in, F10 try-out).
 */
/**
 * Brings a box of the screen into sight; nothing moves when it is in view already. `top`: its top at the top of the
 * screen (a section opened from elsewhere); otherwise to the nearest edge (a note that just appeared).
 */
export type Reveal = (target: ViewInstance | null, place?: 'nearest' | 'top') => void;
const RevealContext = createContext<Reveal>(() => undefined);

/**
 * The screen's Reveal, for a note that appears where the visitor can't see it: e.g. under a list that grew above it and
 * pushed it behind the footer (H3 try-out, 2026-12-25). Call it once the note is laid out (in an effect).
 */
export const useReveal = (): Reveal => useContext(RevealContext);

export function Screen({
  eyebrow,
  title,
  children,
  footer,
  padded = true,
  hero,
  keepPosition = false,
}: {
  eyebrow?: string;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
  padded?: boolean;
  hero?: ReactNode;
  keepPosition?: boolean;
}) {
  const { colors } = useTheme();
  const keyboardOffset = useKeyboardOffset();
  // The footer keeps off the phone's gesture bar or buttons (H1 try-out, 2026-12-24); above a tab bar, the bar does it.
  const aboveTabBar = useContext(BottomTabBarHeightContext) !== undefined;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const reveal = useCallback<Reveal>((target, place = 'nearest') => {
    const scroll = scrollRef.current;
    const inner = scroll?.getInnerViewRef();
    if (!target || !scroll || !inner) return;
    scroll.measureInWindow((_sx, top, _sw, height) => {
      target.measureInWindow((_x, y, _w, h) => {
        if (y >= top && y + Math.min(h, height) <= top + height) return;
        // Where it is in the scrolled page: brought up to the bottom edge, or down to the top edge.
        target.measureLayout(inner, (_left, at) => {
          const up = place === 'nearest' && y + h > top + height;
          scroll.scrollTo({ y: Math.max(0, up ? at + h + space['4'] - height : at - space['4']), animated: true });
        });
      });
    });
  }, []);
  return (
    <SafeAreaView
      edges={aboveTabBar ? ['top'] : ['top', 'bottom']}
      style={[styles.screen, { backgroundColor: colors.bg }]}
    >
      {/* Android keeps the window's size when the keyboard opens (edge to edge): the screen makes room itself, so the
          box being typed in stays in view, and the footer sits above the keyboard (Part 4, 2026-11-16). */}
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'android' ? 'padding' : undefined}
        keyboardVerticalOffset={keyboardOffset}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={hero ? styles.heroScroll : padded ? styles.padded : undefined}
          // Forms (account screens): a tap on a button works while the keyboard is open, and iOS scrolls the box into view.
          keyboardShouldPersistTaps="handled"
          maintainVisibleContentPosition={keepPosition ? { minIndexForVisible: 1 } : undefined}
          automaticallyAdjustKeyboardInsets
        >
          <RevealContext.Provider value={reveal}>
            {hero}
            {hero ? (
              <View style={styles.heroBody}>{children}</View>
            ) : (
              <>
                {eyebrow && (
                  <AppText variant="eyebrow" tone="highlight" style={padded ? undefined : styles.headerInset}>
                    {eyebrow}
                  </AppText>
                )}
                {title && (
                  <AppText
                    variant="display"
                    tone="text"
                    style={[styles.title, padded ? undefined : styles.headerInset]}
                  >
                    {title}
                  </AppText>
                )}
                {children}
              </>
            )}
          </RevealContext.Provider>
        </ScrollView>
        {footer && (
          <View style={[styles.footer, { backgroundColor: colors.bg, borderTopColor: colors.border }]}>{footer}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Card({
  children,
  onPress,
  label,
  style,
}: {
  children: ReactNode;
  onPress?: () => void;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const box = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style];
  return onPress ? (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [box, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  ) : (
    <View style={box}>{children}</View>
  );
}

/**
 * primary: the screen's one main action (red, white label); secondary: sand with a black label; outline: a quieter
 * action, a line in the highlight colour; attention: an action that deletes (ember, black label).
 */
export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'outline' | 'attention';
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const look = {
    primary: { backgroundColor: colors.primary, color: colors.onPrimary },
    secondary: { backgroundColor: colors.highlightFill, color: colors.onHighlightFill },
    outline: { backgroundColor: 'transparent', color: colors.highlight },
    attention: { backgroundColor: colors.attention, color: colors.onAttention },
  }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: look.backgroundColor, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        kind === 'outline' && [styles.outline, { borderColor: colors.highlight }],
      ]}
    >
      {/* The label spans the button, centred: sized to its own words, Android can measure it a little narrower than it
          draws it and cut its last word ("Allow the camera", 2026-11-11). */}
      <Text style={[typeScale.button, styles.buttonLabel, { color: look.color }]}>{label}</Text>
    </Pressable>
  );
}

/** attention: ember with a black label (warnings, closures); info: a quiet card. */
export function Notice({ kind = 'info', children }: { kind?: 'info' | 'attention'; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole={kind === 'attention' ? 'alert' : undefined}
      style={[
        styles.notice,
        kind === 'attention'
          ? { backgroundColor: colors.attention }
          : { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth },
      ]}
    >
      {children}
    </View>
  );
}

/** A photo from the content, read from the phone (it is downloaded with the content). */
export function MediaImage({
  id,
  alt,
  style,
}: {
  id: string | null | undefined;
  alt: string;
  style: StyleProp<ImageStyle>;
}) {
  const { colors } = useTheme();
  const uri = useQuery((db) => (id ? mediaFile(db, id) : Promise.resolve(null)), [id]);
  if (!uri) return <View style={[style as StyleProp<ViewStyle>, { backgroundColor: colors.surface }]} />;
  return (
    <Image
      source={{ uri }}
      style={style}
      contentFit="cover"
      accessibilityLabel={alt}
      accessibilityIgnoresInvertColors
    />
  );
}

export const layout = StyleSheet.create({
  section: { marginTop: space['6'] },
  /** Space under an intro paragraph, before a form. */
  gapBelow: { marginBottom: space['5'] },
  gap: { gap: space['3'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
});

const styles = StyleSheet.create({
  screen: { flex: 1 },
  padded: { padding: space['5'], paddingBottom: space['10'] },
  heroScroll: { paddingBottom: space['10'] },
  heroBody: { paddingHorizontal: space['5'], marginTop: -space['6'] },
  headerInset: { marginHorizontal: space['5'] },
  title: { marginTop: space['1'], marginBottom: space['4'] },
  footer: {
    paddingHorizontal: space['4'],
    paddingTop: space['3'],
    paddingBottom: space['4'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  card: {
    minHeight: touchTargetMin,
    padding: space['4'],
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.85 },
  button: {
    minHeight: touchTargetMin + space['3'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space['5'],
  },
  buttonLabel: { alignSelf: 'stretch', textAlign: 'center' },
  outline: { borderWidth: 1 },
  notice: { padding: space['4'], borderRadius: radius.lg, marginBottom: space['3'] },
});
