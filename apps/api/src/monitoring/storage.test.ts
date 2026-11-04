// Storage monitoring (task 1.10). Made-up files in a temporary folder; no real logs, no real email.
import { mkdtempSync, mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import type { CleanupResult, StorageStatus } from '@petra-city/shared';
import type { MonitoringConfig } from '../config.ts';
import { memoryStorage, setUpOwner, startApi, stopApis, testWebp } from '../testing/api.ts';
import { createSqliteDatabase } from '../testing/sqlite.ts';
import { runMigrations } from '../migrate.ts';
import {
  alertIfNeeded,
  cleanUp,
  cleanupSuggestions,
  countErrors,
  folderBytes,
  measureUsage,
  saveUsage,
  updateErrorCounts,
} from './storage.ts';

const folders: string[] = [];
afterEach(async () => {
  await stopApis();
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A made-up hosting account: home, backups, the API's logs and cPanel's raw log archives. */
function account(): MonitoringConfig {
  const home = mkdtempSync(join(tmpdir(), 'petra-storage-'));
  folders.push(home);
  const config: MonitoringConfig = {
    home,
    backupsDir: join(home, 'backups'),
    appLogsDir: join(home, 'petra-api', 'logs'),
    rawLogsDir: join(home, 'logs'),
    siteName: 'petracity.example.test',
    alertEmail: 'owner@example.test',
  };
  for (const dir of [config.backupsDir, config.appLogsDir, config.rawLogsDir, join(home, 'public_html')]) {
    mkdirSync(dir, { recursive: true });
  }
  writeFileSync(join(config.backupsDir, 'dump.sql.gz'), Buffer.alloc(20_000));
  writeFileSync(join(config.appLogsDir, 'stale-check.log'), Buffer.alloc(3_000));
  writeFileSync(join(home, 'public_html', 'index.html'), Buffer.alloc(50_000));
  return config;
}

const line = (day: string, status: number) =>
  `203.0.113.7 - - [${day}:10:00:00 +0300] "GET /x HTTP/1.1" ${status} 12 "-" "test"`;

describe('measuring', () => {
  it('sorts the app content, photos, audio, logs and backups, and leaves the rest as "other"', async () => {
    const monitoring = account();
    const db = createSqliteDatabase();
    await runMigrations(db);
    const content = memoryStorage();
    const uploads = memoryStorage();
    await content.put('content/v1/places.json', new Uint8Array(1_000), 'application/json');
    await content.put('content/media/abc.webp', new Uint8Array(4_000), 'image/webp');
    await uploads.put('media/def.mp3', new Uint8Array(6_000), 'audio/mpeg');
    const usage = await measureUsage({ db, content, uploads, monitoring, quotaBytes: 1_000_000 });
    expect(usage).toMatchObject({ content: 1_000, images: 4_000, audio: 6_000, database: 0, quota: 1_000_000 });
    expect(usage.backups).toBeGreaterThanOrEqual(20_000);
    expect(usage.logs).toBeGreaterThanOrEqual(3_000);
    // The home folder holds everything above, plus the "SIQ website" file.
    expect(usage.total).toBeGreaterThanOrEqual(73_000);
    expect(usage.other).toBe(usage.total - (1_000 + 4_000 + 6_000 + usage.logs + usage.backups));
    expect(await folderBytes(join(monitoring.home, 'missing'))).toBe(0);
    await db.destroy();
  });

  it('counts 503 and 508 answers per day from the monthly log archives', async () => {
    const monitoring = account();
    const db = createSqliteDatabase();
    await runMigrations(db);
    expect(
      countErrors([line('04/Nov/2026', 503), line('04/Nov/2026', 200), line('03/Nov/2026', 508)].join('\n')),
    ).toEqual(
      new Map([
        ['2026-11-04', new Map([[503, 1]])],
        ['2026-11-03', new Map([[508, 1]])],
      ]),
    );
    writeFileSync(
      join(monitoring.rawLogsDir, 'petracity.example.test-ssl_log-Nov-2026.gz'),
      gzipSync(
        [line('04/Nov/2026', 503), line('04/Nov/2026', 503), line('02/Nov/2026', 508), line('01/Sep/2026', 503)].join(
          '\n',
        ),
      ),
    );
    writeFileSync(
      join(monitoring.rawLogsDir, 'petracity.example.test-Oct-2026.gz'),
      gzipSync(line('31/Oct/2026', 508)),
    );
    // Another site's log is not ours.
    writeFileSync(join(monitoring.rawLogsDir, 'other.example.test-Nov-2026.gz'), gzipSync(line('04/Nov/2026', 503)));
    await updateErrorCounts(db, monitoring, new Date('2026-11-04T12:00:00Z'));
    const rows = await db('server_error_counts').orderBy('date');
    expect(
      rows.map((r: { date: string; status: number; count: number }) => [
        String(r.date).slice(0, 10),
        r.status,
        r.count,
      ]),
    ).toEqual([
      ['2026-10-31', 508, 1],
      ['2026-11-02', 508, 1],
      ['2026-11-04', 503, 2],
    ]);
    await db.destroy();
  });
});

describe('the 85% email', () => {
  it('goes once a week, again when the disk reaches 95%, and never below 85%', async () => {
    const monitoring = account();
    const db = createSqliteDatabase();
    await runMigrations(db);
    const sent: { to: string; subject: string; text: string }[] = [];
    const mailer = async (m: { to: string; subject: string; text: string }) => void sent.push(m);
    const usage = (total: number) => ({
      content: 0,
      images: 0,
      audio: 0,
      database: 0,
      logs: 0,
      backups: 0,
      other: total,
      total,
      quota: 1_000,
    });
    const day = (n: number) => new Date(Date.parse('2026-11-04T04:00:00Z') + n * 86_400_000);
    const url = 'https://example.test/admin/#/storage';
    expect(await alertIfNeeded(db, monitoring, usage(840), mailer, day(0), url)).toBe('not_needed');
    expect(await alertIfNeeded(db, monitoring, usage(860), mailer, day(0), url)).toBe('sent');
    expect(sent[0]).toMatchObject({ to: 'owner@example.test', subject: 'Petra City: the hosting disk is 86% full' });
    expect(sent[0]?.text).toContain(url);
    expect(await alertIfNeeded(db, monitoring, usage(870), mailer, day(3), url)).toBe('recently_sent');
    expect(await alertIfNeeded(db, monitoring, usage(960), mailer, day(4), url)).toBe('sent');
    expect(sent[1]?.text).toContain('uploads are paused');
    expect(await alertIfNeeded(db, monitoring, usage(870), mailer, day(12), url)).toBe('sent');
    expect(await alertIfNeeded(db, { ...monitoring, alertEmail: null }, usage(990), mailer, day(30), url)).toBe(
      'no_address',
    );
    expect(sent).toHaveLength(3);
    await db.destroy();
  });
});

describe('cleanup', () => {
  it('suggests app content versions beyond the last 3 and logs older than 30 days, and deletes only what is confirmed', async () => {
    const monitoring = account();
    const db = createSqliteDatabase();
    await runMigrations(db);
    const content = memoryStorage();
    for (let n = 1; n <= 5; n++) {
      await content.put(`content/v${n}/places.json`, new Uint8Array(100 * n), 'application/json');
      await db('content_versions').insert({
        id: `01JB00000000000000000000${String(n).padStart(2, '0')}`,
        n,
        status: 'published',
        created_at: '2026-11-04 00:00:00.000',
      });
    }
    const old = join(monitoring.rawLogsDir, 'petracity.example.test-Sep-2026.gz');
    writeFileSync(old, Buffer.alloc(700));
    const fortyDaysAgo = new Date('2026-09-25T00:00:00Z');
    utimesSync(old, fortyDaysAgo, fortyDaysAgo);
    const now = new Date('2026-11-04T10:00:00Z');
    const deps = { db, content, uploads: null, monitoring, quotaBytes: 1_000_000 };

    const suggested = await cleanupSuggestions(deps, now);
    expect(suggested.versions).toEqual([
      { id: 'v1', label: 'Version 1', bytes: 100 },
      { id: 'v2', label: 'Version 2', bytes: 200 },
    ]);
    expect(suggested.logs).toEqual([
      { id: 'raw/petracity.example.test-Sep-2026.gz', label: 'petracity.example.test-Sep-2026.gz', bytes: 700 },
    ]);

    // Only items still suggested are deleted: v3 is kept even if asked for.
    expect(await cleanUp(deps, 'versions', ['v1', 'v3'], null, now)).toEqual({
      deleted: 1,
      bytes: 100,
    });
    expect(content.files.has('content/v1/places.json')).toBe(false);
    expect(content.files.has('content/v3/places.json')).toBe(true);
    await db.destroy();
  });
});

describe('the dashboard', () => {
  it('shows the latest measurement, lets the owner clean up, and refuses uploads at 95%', async () => {
    const monitoring = account();
    const api = await startApi({ monitoring: { config: monitoring, quotaBytes: 1_000_000 } });
    const owner = await setUpOwner(api);
    expect(((await owner.get('/storage')).body as unknown as StorageStatus).level).toBe('unknown');
    const measured = (await owner.post('/storage/measure', {})).body as unknown as StorageStatus;
    expect(measured.level).toBe('ok');
    expect(measured.usage?.backups).toBeGreaterThanOrEqual(20_000);

    const nothing = (await owner.post('/storage/cleanup', { kind: 'logs', items: ['raw/none.gz'] }))
      .body as unknown as CleanupResult;
    expect(nothing.deleted).toBe(0);

    await saveUsage(
      api.db,
      {
        content: 0,
        images: 0,
        audio: 0,
        database: 0,
        logs: 0,
        backups: 0,
        other: 960_000,
        total: 960_000,
        quota: 1_000_000,
      },
      new Date('2026-11-03T11:00:00Z'),
    );
    const refused = await owner.upload('/media/upload?kind=image&width=10&height=10', testWebp(3), 'image/webp');
    expect(refused).toMatchObject({ status: 507, body: { error: 'storage_full' } });
  });
});
