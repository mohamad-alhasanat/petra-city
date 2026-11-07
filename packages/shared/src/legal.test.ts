import { describe, expect, it } from 'vitest';
import { LEGAL_DOCUMENTS, inlineRuns, legalText, parseLegal } from './legal.ts';
import type { LegalBlock } from './legal.ts';

/** Every word of a text, joined. */
const words = (blocks: readonly LegalBlock[]) =>
  blocks.flatMap((b) => (b.kind === 'table' ? [...b.header, ...b.rows.flat()] : [b.text])).join(' ');

describe('the legal texts (Q79)', () => {
  it('read headings, paragraphs, bullets, tables and bold', () => {
    const text = parseLegal(
      '<!-- note -->\n# Title\n\nLead.\n\n### 1. Part\n\n- **Bold:** rest\n\n| A | B |\n| --- | --- |\n| a1 | b1 |\n\nEnd.\n',
    );
    expect(text.title).toBe('Title');
    expect(text.blocks).toEqual([
      { kind: 'paragraph', text: 'Lead.' },
      { kind: 'heading', text: '1. Part' },
      { kind: 'bullet', text: '**Bold:** rest' },
      { kind: 'table', header: ['A', 'B'], rows: [['a1', 'b1']] },
      { kind: 'paragraph', text: 'End.' },
    ]);
    expect(inlineRuns('**Bold:** rest')).toEqual([
      { text: 'Bold:', bold: true },
      { text: ' rest', bold: false },
    ]);
  });

  it('are complete: a title, no placeholder left, and SIQ as the operator', () => {
    for (const document of LEGAL_DOCUMENTS) {
      const text = legalText(document);
      expect(text.title, document).not.toBe('');
      const all = words(text.blocks);
      expect(all, document).not.toMatch(/\[[^\]]*\]/);
      expect(all, document).toContain('SIQ');
    }
    expect(words(legalText('privacy').blocks)).toContain('14 days after it is rejected');
  });
});
