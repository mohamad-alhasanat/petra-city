// Petra City's legal texts (Q79, finalised 2026-11-07): the Terms of Use, the Privacy Policy and the Provider Agreement.
// The source is docs/legal/*.md; `pnpm legal:build` copies it into legal.generated.ts (a test checks they match), so the
// app shows them offline and the web app (M5) can use the same text. Visitors accept the Terms and the Privacy Policy
// when they create an account; providers accept the Provider Agreement (and confirm they are 18 or over) when they
// apply. Each acceptance records LEGAL_VERSION.
import { LEGAL_MARKDOWN } from './legal.generated.ts';

/**
 * The version of the texts in force: the date of their last change, with .2, .3… for later changes the same day. Raise it
 * whenever docs/legal/*.md changes. 2026-11-07.2: listings public, contact for Petra City only (Q89); deletion (Q90).
 * 2026-11-20 (Stage F6, canvas board 10): licence documents (Q162, Q173), the Petra City order and no paid placement
 * (Q170–Q172), each listing's cancellation (Q156), a tour's entry ticket (Q161, Q188). Providers accept it again in the
 * app before their next send; signed-in visitors see a one-time notice (Q209). 2026-12-01 (C4, Q246–Q268): a provider is
 * paid only after the service has started, on the 22nd of each month; no refund once it has started; contact details
 * between the visitor and the provider once the free cancellation has ended; a booking is never moved outside the app.
 * 2026-12-02 (M1.4, Q272–Q275): Google sign-in: what Google shares and the link to the Google account (Privacy Policy
 * §3–§5); keep the Google account you sign in with to yourself (Terms §3). 2026-12-25 (Stage H, Q312, Q324, Q325, Q327,
 * Q332, Q334, Q338): rides with a driver, confirmed at once and bookable up to the pickup; shared departures, their seats
 * and bags, and their minimum passengers by a deadline, cancelled and refunded in full automatically (Terms §4,
 * Provider Agreement §3 and §5).
 */
export const LEGAL_VERSION = '2026-12-25';

export const LEGAL_DOCUMENTS = ['terms', 'privacy', 'provider'] as const;
export type LegalDocument = (typeof LEGAL_DOCUMENTS)[number];

export type LegalBlock =
  | { readonly kind: 'heading'; readonly text: string }
  | { readonly kind: 'paragraph'; readonly text: string }
  | { readonly kind: 'bullet'; readonly text: string }
  | { readonly kind: 'table'; readonly header: readonly string[]; readonly rows: readonly (readonly string[])[] };

export interface LegalText {
  readonly title: string;
  readonly blocks: readonly LegalBlock[];
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());

/**
 * The few Markdown forms the legal texts use: `#` title, `###` headings, paragraphs, `- ` bullets, pipe tables and
 * `**bold**` (kept in the text; see inlineRuns). HTML comments are skipped.
 */
export function parseLegal(markdown: string): LegalText {
  let title = '';
  const blocks: LegalBlock[] = [];
  let table: { header: string[]; rows: string[][] } | null = null;
  const closeTable = () => {
    if (table) blocks.push({ kind: 'table', header: table.header, rows: table.rows });
    table = null;
  };
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('|')) {
      const row = cells(line);
      if (!table) table = { header: row, rows: [] };
      else if (!row.every((cell) => /^:?-{3,}:?$/.test(cell))) table.rows.push(row);
      continue;
    }
    closeTable();
    if (line === '' || line.startsWith('<!--')) continue;
    if (line.startsWith('# ')) title = line.slice(2).trim();
    else if (line.startsWith('### ')) blocks.push({ kind: 'heading', text: line.slice(4).trim() });
    else if (line.startsWith('- ')) blocks.push({ kind: 'bullet', text: line.slice(2).trim() });
    else blocks.push({ kind: 'paragraph', text: line });
  }
  closeTable();
  return { title, blocks };
}

/** A line split into plain and bold runs (`**bold**`). */
export function inlineRuns(text: string): { readonly text: string; readonly bold: boolean }[] {
  return text
    .split(/(\*\*[^*]+\*\*)/)
    .filter((part) => part !== '')
    .map((part) =>
      part.startsWith('**') && part.endsWith('**')
        ? { text: part.slice(2, -2), bold: true }
        : { text: part, bold: false },
    );
}

/** A legal text, ready to show. */
export const legalText = (document: LegalDocument): LegalText => parseLegal(LEGAL_MARKDOWN[document]);
