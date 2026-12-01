import { describe, expect, it } from 'vitest';
import { columnName, crc32, workbookFiles, xlsx, xmlText } from './xlsx.ts';

const u16 = (b: Uint8Array, at: number) => b[at]! | (b[at + 1]! << 8);
const u32 = (b: Uint8Array, at: number) => (b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16) | (b[at + 3]! << 24)) >>> 0;

describe('the Excel files (C4.2, suggestions a and b)', () => {
  it('names columns as Excel does', () => {
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  });

  it('escapes text, and drops what XML cannot hold', () => {
    expect(xmlText(`Test & "Sons" <Co> 'x'\u0001`)).toBe('Test &amp; &quot;Sons&quot; &lt;Co&gt; &apos;x&apos;');
  });

  it('checks each file with CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('writes the header in bold, amounts in JOD with 3 decimals, and text as it is', () => {
    const files = new Map(
      workbookFiles([
        {
          name: 'Payout 2026-12-22',
          rows: [
            ['Provider', 'Amount (JOD)'],
            ['Test & Co', { fils: 168_500 }],
            [null, 3],
          ],
        },
      ]),
    );
    const sheet = files.get('xl/worksheets/sheet1.xml') ?? '';
    expect(sheet).toContain('<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Provider</t></is></c>');
    expect(sheet).toContain('<c r="B2" s="2"><v>168.5</v></c>');
    expect(sheet).toContain('<t xml:space="preserve">Test &amp; Co</t>');
    expect(sheet).toContain('<row r="3"><c r="B3"><v>3</v></c></row>');
    expect(files.get('xl/workbook.xml')).toContain('<sheet name="Payout 2026-12-22" sheetId="1" r:id="rId1"/>');
  });

  it('is a zip of its files, stored, with the central directory at the end', () => {
    const bytes = xlsx([
      { name: 'One', rows: [['A']] },
      { name: 'One', rows: [['B']] },
    ]);
    expect(u32(bytes, 0)).toBe(0x04034b50);
    const end = bytes.length - 22;
    expect(u32(bytes, end)).toBe(0x06054b50);
    // [Content_Types].xml, _rels/.rels, workbook, its rels, styles, and the 2 sheets.
    expect(u16(bytes, end + 10)).toBe(7);
    const centralAt = u32(bytes, end + 16);
    expect(u32(bytes, centralAt)).toBe(0x02014b50);
    const nameLength = u16(bytes, centralAt + 28);
    expect(new TextDecoder().decode(bytes.slice(centralAt + 46, centralAt + 46 + nameLength))).toBe(
      '[Content_Types].xml',
    );
    // Two sheets of the same name get told apart.
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('<sheet name="One" sheetId="1"');
    expect(text).toContain('<sheet name="One 2" sheetId="2"');
  });
});
