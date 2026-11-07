import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { generatedLegal } from './build.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));

describe('the legal texts in the app', () => {
  it('match docs/legal (run `pnpm legal:build` after a change)', () => {
    const current = readFileSync(join(root, 'packages/shared/src/legal.generated.ts'), 'utf8').replace(/\r\n/g, '\n');
    expect(current).toBe(generatedLegal());
  });
});
