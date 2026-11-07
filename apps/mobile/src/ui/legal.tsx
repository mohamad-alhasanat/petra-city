// The legal texts on screen (Q79, 2026-11-07): headings, paragraphs, bullets and the tables (shown as one card per row,
// readable on a phone), with **bold** kept. The texts come with the app (@petra-city/shared legal.ts), so they open
// offline.
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { inlineRuns, legalText, space } from '@petra-city/shared';
import type { LegalBlock, LegalDocument } from '@petra-city/shared';
import { fontFamily, useTheme } from '../theme';
import { AppText, Card, layout } from './index';

/** A line with its **bold** parts. */
function Rich({ text, variant = 'body' }: { text: string; variant?: 'body' | 'small' }) {
  return (
    <AppText variant={variant}>
      {inlineRuns(text).map((run, i) =>
        run.bold ? (
          <Text key={i} style={styles.bold}>
            {run.text}
          </Text>
        ) : (
          run.text
        ),
      )}
    </AppText>
  );
}

function Block({ block }: { block: LegalBlock }) {
  const { colors } = useTheme();
  switch (block.kind) {
    case 'heading':
      return (
        <AppText variant="title" tone="text" style={styles.heading}>
          {block.text}
        </AppText>
      );
    case 'paragraph':
      return <Rich text={block.text} />;
    case 'bullet':
      return (
        <View style={styles.bullet}>
          <View style={[styles.dot, { backgroundColor: colors.highlight }]} />
          <View style={styles.grow}>
            <Rich text={block.text} />
          </View>
        </View>
      );
    case 'table':
      return (
        <View style={layout.gap}>
          {block.rows.map((row, r) => (
            <Card key={r}>
              <Rich text={row[0] ?? ''} />
              {row.slice(1).map((cell, c) => (
                <AppText key={c} variant="small" tone="muted" style={styles.cell}>
                  {`${block.header[c + 1] ?? ''}: ${cell}`}
                </AppText>
              ))}
            </Card>
          ))}
        </View>
      );
  }
}

/** A whole legal text. */
export function LegalView({ document }: { document: LegalDocument }) {
  const text = legalText(document);
  return (
    <View style={styles.text}>
      {text.blocks.map((block, i) => (
        <Block key={i} block={block} />
      ))}
    </View>
  );
}

/** A tappable name of a legal text inside a sentence (it opens the text). */
export function LegalLink({ document, label }: { document: LegalDocument; label: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <Text
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: document } })}
      style={[styles.link, { color: colors.highlight }]}
    >
      {label}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { gap: space['3'] },
  heading: { marginTop: space['4'] },
  bold: { fontFamily: fontFamily.uiSemiBold },
  bullet: { flexDirection: 'row', gap: space['3'], alignItems: 'flex-start' },
  dot: { width: space['2'], height: space['2'], borderRadius: space['1'], marginTop: space['2'] },
  grow: { flex: 1 },
  cell: { marginTop: space['1'] },
  link: { fontFamily: fontFamily.uiSemiBold, textDecorationLine: 'underline' },
});
