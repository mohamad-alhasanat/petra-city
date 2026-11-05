// Guards against secrets in the repository (runs with `pnpm test`).
// - Example env files must leave every secret-looking setting empty.
// - No tracked file may contain a private key.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// Files git still lists but that were just deleted (not committed yet) cannot hold anything.
const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && existsSync(join(root, f)));
const SECRET_NAME = /(PASSWORD|SECRET|TOKEN|PRIVATE|ACCESS_KEY|API_KEY|SETUP_CODE)/i;

describe('no secrets in the repository', () => {
  it('example env files leave secret settings empty', () => {
    const offenders: string[] = [];
    for (const file of tracked.filter((f) => /(^|\/)\.env(\..+)?$/.test(f))) {
      for (const line of readFileSync(join(root, file), 'utf8').split(/\r?\n/)) {
        const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
        if (match?.[1] && SECRET_NAME.test(match[1]) && match[2]?.trim()) offenders.push(`${file}: ${match[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('only example env files are tracked', () => {
    expect(tracked.filter((f) => /(^|\/)\.env$/.test(f))).toEqual([]);
  });

  it('no tracked file contains a private key', () => {
    const offenders = tracked.filter((f) => {
      if (/\.(png|jpe?g|webp|ttf|woff2?|pdf|zip|ico)$/i.test(f)) return false;
      return /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(readFileSync(join(root, f), 'utf8'));
    });
    expect(offenders).toEqual([]);
  });
});
