// Every refusal says why (Mohamad, 2026-11-04). This test fails when the API can send an error code, or a reason code
// for a field or a publish check, that has no words in the dashboard (apps/dashboard/src/locales/en.json), or when a
// field the API can name has no label.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as shared from '../../packages/shared/src/index.ts';
import { API_ERRORS, BUILT_IN_MESSAGES } from '../../packages/shared/src/index.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const en = JSON.parse(readFileSync(join(root, 'apps/dashboard/src/locales/en.json'), 'utf8')) as {
  errors: Record<string, string>;
  fields: Record<string, string>;
  field: Record<string, string>;
};

/** The TypeScript sources (not tests) under a folder. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'testing' ? [] : sources(path);
    return name.endsWith('.ts') && !name.endsWith('.test.ts') ? [path] : [];
  });
}

const CODE = "'([a-z]+(?:_[a-z]+)*)'";
/** Where a reason code is written: a problem's message, a zod check's message, or a refusal. */
const PATTERNS = [
  new RegExp(`(?:message|refused):\\s*${CODE}`, 'g'),
  new RegExp(`\\berror:\\s*${CODE}`, 'g'),
  new RegExp(`\\.(?:min|max|regex|refine|length)\\([^;]*?,\\s*${CODE}\\)`, 'g'),
  // z.email('email_invalid'), but not allowed values such as z.literal('closed')
  new RegExp(`z\\.(?!literal|enum)\\w+\\(${CODE}\\)`, 'g'),
];

function reasonCodes(): Map<string, string> {
  const found = new Map<string, string>();
  for (const file of [...sources(join(root, 'packages/shared/src')), ...sources(join(root, 'apps/api/src'))]) {
    const text = readFileSync(file, 'utf8');
    for (const pattern of PATTERNS) {
      for (const match of text.matchAll(pattern)) found.set(match[1] as string, file.slice(root.length));
    }
  }
  return found;
}

describe('every refusal has words', () => {
  it('each API error code has a message', () => {
    const missing = API_ERRORS.filter((code) => !en.errors[code]);
    expect(missing).toEqual([]);
  });

  it('refusals that list reasons can also be worded without them', () => {
    for (const code of ['invalid_request', 'publish_blocked', 'point_in_use']) {
      expect(en.errors[`${code}_plain`], code).toBeTruthy();
    }
  });

  it("each reason code (ours and zod's built-in checks) has words", () => {
    const codes = reasonCodes();
    expect(codes.size).toBeGreaterThan(40);
    for (const code of BUILT_IN_MESSAGES) codes.set(code, 'packages/shared/src/messages.ts');
    const missing = [...codes].filter(([code]) => !en.fields[code] && !en.errors[code]).map(([c, f]) => `${c} (${f})`);
    expect(missing).toEqual([]);
  });

  it('each field a form sends has a label', () => {
    // Kept by the form itself, never typed by a person.
    const internal = new Set(['revision', 'data', 'id', 'updated_at', 'submitted_at', 'replied_at']);
    // Used inside another field: their problems show under that field's label (hours → Opening hours; a tour's
    // answers and stops → The tour, Stage F3; a Things To Do listing's → The experience, Stage F4; a place to stay's
    // answers → The stay, its room types and their beds → Room type 2, Stage F8; a restaurant's answers → The
    // restaurant, its menu, a section and a dish → Menu, section 2, dish 3, Stage F10).
    const nested = new Set([
      'HoursInputSchema',
      'RecurrenceInputSchema',
      'TourInputSchema',
      'TourStopInputSchema',
      'ExperienceInputSchema',
      'StayInputSchema',
      'RoomInputSchema',
      'RoomBedInputSchema',
      'RestaurantInputSchema',
      'MenuSectionInputSchema',
      'DishInputSchema',
    ]);
    const missing = new Set<string>();
    for (const [name, value] of Object.entries(shared)) {
      if (!/(Input|Request)Schema$/.test(name) || nested.has(name)) continue;
      const shape = (value as { shape?: Record<string, unknown> }).shape;
      for (const key of Object.keys(shape ?? {})) {
        if (!internal.has(key) && !en.field[key]) missing.add(`${key} (${name})`);
      }
    }
    expect([...missing]).toEqual([]);
  });
});
