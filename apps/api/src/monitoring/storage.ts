// Storage monitoring (task 1.10; docs/HOSTING.md → Storage monitoring): measuring the account's disk use, counting
// 503 and 508 answers in the subdomain's access logs, warning Mohamad by email at 85%, and the cleanup suggestions.
// Nothing here deletes anything by itself: `cleanUp` only runs after the owner confirms in the dashboard.
import { spawn } from 'node:child_process';
import { lstat, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { Knex } from 'knex';
import { AUDIO_TYPES, IMAGE_TYPES, storageLevel } from '@petra-city/shared';
import type { CleanupItem, StorageBreakdown, StorageLevel, StorageStatus } from '@petra-city/shared';
import { writeAudit } from '../audit.ts';
import type { MonitoringConfig } from '../config.ts';
import type { Storage } from '../storage/index.ts';
import { fromDbTime, toDbTime } from '../time.ts';

type Values = Record<string, unknown>;

export interface MonitoringDependencies {
  readonly db: Knex;
  /** The public content store (the app's content and published media live under content/). */
  readonly content: Storage | null;
  /** The private uploads folder (draft photos and audio). */
  readonly uploads: Storage | null;
  readonly monitoring: MonitoringConfig;
  readonly quotaBytes: number | null;
}

// ── Measuring ───────────────────────────────────────────────────────────────────────────────────

export class MeasureTimeout extends Error {}

/**
 * The disk space a folder takes, as the hosting counts it (blocks, or sizes where blocks are not known). Links are
 * not followed (~/www points into public_html), and unreadable folders are skipped.
 */
export async function folderBytes(path: string, deadline = Infinity): Promise<number> {
  let total = 0;
  const stack = [path];
  while (stack.length > 0) {
    if (Date.now() > deadline) throw new MeasureTimeout(`Measuring took too long (in ${path})`);
    const dir = stack.pop() as string;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = join(dir, entry.name);
      try {
        const info = await lstat(full);
        total += info.blocks ? info.blocks * 512 : info.size;
      } catch {
        continue;
      }
      if (entry.isDirectory()) stack.push(full);
    }
  }
  return total;
}

const IMAGE_EXT = new Set(Object.values(IMAGE_TYPES) as string[]);
const AUDIO_EXT = new Set(Object.values(AUDIO_TYPES) as string[]);
const kindOf = (key: string): 'images' | 'audio' | 'content' => {
  const ext = key.split('.').pop()?.toLowerCase() ?? '';
  return IMAGE_EXT.has(ext) ? 'images' : AUDIO_EXT.has(ext) ? 'audio' : 'content';
};

/** The database's size on disk (MySQL); local development and tests use SQLite and count 0. */
export async function databaseBytes(db: Knex): Promise<number> {
  const client = (db.client as { config?: { client?: unknown } }).config?.client;
  if (typeof client !== 'string' || !client.startsWith('mysql')) return 0;
  const [rows] = (await db.raw(
    'SELECT COALESCE(SUM(data_length + index_length), 0) AS b FROM information_schema.tables WHERE table_schema = DATABASE()',
  )) as [{ b: number | string }[]];
  return Number(rows[0]?.b ?? 0);
}

/** cPanel's raw access log archives for our subdomain (~/logs/<site>-Nov-2026.gz and -ssl_log-…). */
async function rawLogFiles(monitoring: MonitoringConfig): Promise<{ name: string; path: string }[]> {
  if (!monitoring.siteName) return [];
  try {
    return (await readdir(monitoring.rawLogsDir))
      .filter((name) => name.startsWith(`${monitoring.siteName}-`))
      .map((name) => ({ name, path: join(monitoring.rawLogsDir, name) }));
  } catch {
    return [];
  }
}

/**
 * One measurement. The account total is the home folder plus the database; "other" (the SIQ website and the app's
 * server files) is what is left. Walking the home folder stops after `deadlineMs`, well inside the host's 60-second rule.
 */
export async function measureUsage(deps: MonitoringDependencies, deadlineMs = 40_000): Promise<StorageBreakdown> {
  const deadline = Date.now() + deadlineMs;
  const sizes = { content: 0, images: 0, audio: 0 };
  for (const file of deps.content ? await deps.content.list('content/') : []) sizes[kindOf(file.key)] += file.size;
  for (const file of deps.uploads ? await deps.uploads.list('media/') : []) sizes[kindOf(file.key)] += file.size;
  const database = await databaseBytes(deps.db);
  let logs = await folderBytes(deps.monitoring.appLogsDir, deadline);
  for (const file of await rawLogFiles(deps.monitoring)) logs += (await lstat(file.path)).size;
  const backups = await folderBytes(deps.monitoring.backupsDir, deadline);
  const total = (await folderBytes(deps.monitoring.home, deadline)) + database;
  const known = sizes.content + sizes.images + sizes.audio + database + logs + backups;
  return { ...sizes, database, logs, backups, other: Math.max(0, total - known), total, quota: deps.quotaBytes };
}

export async function saveUsage(db: Knex, usage: StorageBreakdown, at: Date): Promise<void> {
  await db('storage_usage').insert({
    measured_at: toDbTime(at),
    content_bytes: usage.content,
    images_bytes: usage.images,
    audio_bytes: usage.audio,
    database_bytes: usage.database,
    logs_bytes: usage.logs,
    backups_bytes: usage.backups,
    other_bytes: usage.other,
    total_bytes: usage.total,
    quota_bytes: usage.quota,
  });
}

export async function latestUsage(db: Knex): Promise<{ at: string; usage: StorageBreakdown } | null> {
  const row = (await db('storage_usage').orderBy('id', 'desc').first()) as Values | undefined;
  if (!row) return null;
  const n = (column: string) => Number(row[column] ?? 0);
  return {
    at: fromDbTime(String(row.measured_at)),
    usage: {
      content: n('content_bytes'),
      images: n('images_bytes'),
      audio: n('audio_bytes'),
      database: n('database_bytes'),
      logs: n('logs_bytes'),
      backups: n('backups_bytes'),
      other: n('other_bytes'),
      total: n('total_bytes'),
      quota: row.quota_bytes === null ? null : n('quota_bytes'),
    },
  };
}

/** The level of the latest measurement (uploads stop at 'full'). */
export async function currentLevel(db: Knex): Promise<StorageLevel> {
  const latest = await latestUsage(db);
  return latest ? storageLevel(latest.usage.total, latest.usage.quota) : 'unknown';
}

// ── 503 and 508 answers ─────────────────────────────────────────────────────────────────────────

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Combined log format: 1.2.3.4 - - [04/Nov/2026:16:11:00 +0200] "GET / HTTP/1.1" 503 123 "…" "…"
const LINE = /\[(\d{2})\/([A-Z][a-z]{2})\/(\d{4}):[^\]]*\] "[^"]*" (\d{3}) /;

/** 503 and 508 answers per day ("YYYY-MM-DD" → status → count) in access log text. */
export function countErrors(text: string): Map<string, Map<number, number>> {
  const days = new Map<string, Map<number, number>>();
  for (const line of text.split('\n')) {
    const m = LINE.exec(line);
    if (!m) continue;
    const status = Number(m[4]);
    if (status !== 503 && status !== 508) continue;
    const month = MONTHS.indexOf(m[2] as string) + 1;
    if (month === 0) continue;
    const day = `${m[3]}-${String(month).padStart(2, '0')}-${m[1]}`;
    const counts = days.get(day) ?? new Map<number, number>();
    counts.set(status, (counts.get(status) ?? 0) + 1);
    days.set(day, counts);
  }
  return days;
}

/** Counts the last 8 days from this month's and last month's log archives, and saves them (recounted each day). */
export async function updateErrorCounts(db: Knex, monitoring: MonitoringConfig, now: Date): Promise<void> {
  if (!monitoring.siteName) return;
  const wanted: string[] = [];
  for (const back of [0, 1]) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
    const stamp = `${MONTHS[d.getUTCMonth()]}-${d.getUTCFullYear()}.gz`;
    wanted.push(`${monitoring.siteName}-${stamp}`, `${monitoring.siteName}-ssl_log-${stamp}`);
  }
  const totals = new Map<string, Map<number, number>>();
  for (const name of wanted) {
    let text: string;
    try {
      text = gunzipSync(await readFile(join(monitoring.rawLogsDir, name))).toString('utf8');
    } catch {
      continue;
    }
    for (const [day, counts] of countErrors(text)) {
      const into = totals.get(day) ?? new Map<number, number>();
      for (const [status, count] of counts) into.set(status, (into.get(status) ?? 0) + count);
      totals.set(day, into);
    }
  }
  const since = new Date(now.getTime() - 8 * 86_400_000).toISOString().slice(0, 10);
  await db.transaction(async (trx) => {
    await trx('server_error_counts').where('date', '>=', since).delete();
    for (const [day, counts] of totals) {
      if (day < since) continue;
      for (const [status, count] of counts) await trx('server_error_counts').insert({ date: day, status, count });
    }
  });
}

async function errorsSince(db: Knex, now: Date): Promise<StorageStatus['errors']> {
  const since = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
  const rows = (await db('server_error_counts')
    .where('date', '>=', since)
    .groupBy('status')
    .select('status')
    .sum({ n: 'count' })) as { status: number; n: number | string }[];
  const count = (status: number) => Number(rows.find((r) => Number(r.status) === status)?.n ?? 0);
  return { since, counts: { '503': count(503), '508': count(508) } };
}

// ── The 85% email ───────────────────────────────────────────────────────────────────────────────

export type Mailer = (message: {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
}) => Promise<void>;

/** Sends through the hosting's own mail program (docs/HOSTING.md → Storage monitoring). */
export function sendmailMailer(path = '/usr/sbin/sendmail'): Mailer {
  return (message) =>
    new Promise((resolve, reject) => {
      const child = spawn(path, ['-t', '-i'], { stdio: ['pipe', 'ignore', 'pipe'] });
      let errors = '';
      child.stderr.on('data', (chunk: Buffer) => (errors += chunk.toString()));
      child.on('error', reject);
      child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`sendmail exited ${code}: ${errors}`))));
      child.stdin.end(
        `To: ${message.to}\nSubject: ${message.subject}\nContent-Type: text/plain; charset=utf-8\n\n${message.text}\n`,
      );
    });
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(bytes < 100 * 1024 * 1024 ? 1 : 0)} MB`;

/**
 * At 85% or more: one email to ALERT_EMAIL, then none for 7 days unless the level rises to 95%. Returns what happened.
 */
export async function alertIfNeeded(
  db: Knex,
  monitoring: MonitoringConfig,
  usage: StorageBreakdown,
  mailer: Mailer,
  now: Date,
  dashboardUrl: string,
): Promise<'not_needed' | 'recently_sent' | 'no_address' | 'sent'> {
  const level = storageLevel(usage.total, usage.quota);
  if (level !== 'danger' && level !== 'full') return 'not_needed';
  const last = (await db('audit_log').where({ action: 'storage.alert' }).orderBy('id', 'desc').first('at', 'after')) as
    { at: string; after: string | null } | undefined;
  if (last) {
    const lastLevel = (JSON.parse(last.after ?? '{}') as { level?: string }).level;
    const recent = now.getTime() - Date.parse(fromDbTime(String(last.at))) < 7 * 86_400_000;
    if (recent && (lastLevel === level || lastLevel === 'full')) return 'recently_sent';
  }
  if (!monitoring.alertEmail) return 'no_address';
  const percent = Math.round((usage.total / (usage.quota as number)) * 100);
  await mailer({
    to: monitoring.alertEmail,
    subject: `Petra City: the hosting disk is ${percent}% full`,
    text: [
      `The hosting account is ${percent}% full (${mb(usage.total)} of ${mb(usage.quota as number)}).`,
      level === 'full' ? 'New photo and audio uploads are paused until space is freed.' : '',
      '',
      `App content: ${mb(usage.content)}`,
      `Photos: ${mb(usage.images)}`,
      `Audio: ${mb(usage.audio)}`,
      `Database: ${mb(usage.database)}`,
      `Logs: ${mb(usage.logs)}`,
      `Backups: ${mb(usage.backups)}`,
      `SIQ website and other: ${mb(usage.other)}`,
      '',
      `Details and cleanup suggestions: ${dashboardUrl}`,
    ]
      .filter((line, i, all) => line !== '' || all[i - 1] !== '')
      .join('\n'),
  });
  await writeAudit(
    db,
    { userId: null, action: 'storage.alert', entityType: 'storage', after: { level, percent } },
    now,
  );
  return 'sent';
}

// ── Cleanup suggestions ─────────────────────────────────────────────────────────────────────────

const VERSION_KEY = /^content\/v(\d+)\//;
const LOG_AGE_MS = 30 * 86_400_000;

/** App content versions beyond the last 3 published, and Petra City logs older than 30 days. */
export async function cleanupSuggestions(
  deps: MonitoringDependencies,
  now: Date,
): Promise<{ versions: CleanupItem[]; logs: CleanupItem[] }> {
  const versions: CleanupItem[] = [];
  if (deps.content) {
    const keep = new Set(
      (
        (await deps
          .db('content_versions')
          .where({ status: 'published' })
          .orderBy('n', 'desc')
          .limit(3)
          .select('n')) as {
          n: number;
        }[]
      ).map((r) => Number(r.n)),
    );
    const newest = Math.max(0, ...keep);
    const sizes = new Map<number, number>();
    for (const file of await deps.content.list('content/v')) {
      const m = VERSION_KEY.exec(file.key);
      if (m) sizes.set(Number(m[1]), (sizes.get(Number(m[1])) ?? 0) + file.size);
    }
    for (const [n, bytes] of [...sizes].sort((a, b) => a[0] - b[0])) {
      // Never the versions phones may still be using, and never one newer than the current version.
      if (!keep.has(n) && n < newest) versions.push({ id: `v${n}`, label: `Version ${n}`, bytes });
    }
  }
  const logs: CleanupItem[] = [];
  const old = async (dir: string, prefix: string, filter: (name: string) => boolean) => {
    let names: string[];
    try {
      names = await readdir(dir);
    } catch {
      return;
    }
    for (const name of names.filter(filter)) {
      const info = await lstat(join(dir, name));
      if (info.isFile() && now.getTime() - info.mtimeMs > LOG_AGE_MS) {
        logs.push({ id: `${prefix}/${name}`, label: name, bytes: info.size });
      }
    }
  };
  await old(deps.monitoring.appLogsDir, 'app', () => true);
  const site = deps.monitoring.siteName;
  if (site) await old(deps.monitoring.rawLogsDir, 'raw', (name) => name.startsWith(`${site}-`));
  return { versions, logs };
}

/** Deletes the suggested items the owner confirmed (only those still suggested), and writes it to the change log. */
export async function cleanUp(
  deps: MonitoringDependencies,
  kind: 'versions' | 'logs',
  ids: readonly string[],
  userId: string | null,
  now: Date,
): Promise<{ deleted: number; bytes: number }> {
  const suggested = (await cleanupSuggestions(deps, now))[kind];
  const chosen = suggested.filter((item) => ids.includes(item.id));
  for (const item of chosen) {
    if (kind === 'versions' && deps.content) {
      for (const file of await deps.content.list(`content/${item.id}/`)) await deps.content.delete(file.key);
    } else if (kind === 'logs') {
      const [where, name] = item.id.split('/') as ['app' | 'raw', string];
      await rm(join(where === 'app' ? deps.monitoring.appLogsDir : deps.monitoring.rawLogsDir, name), { force: true });
    }
  }
  const bytes = chosen.reduce((sum, item) => sum + item.bytes, 0);
  if (chosen.length > 0) {
    await writeAudit(
      deps.db,
      {
        userId,
        action: 'storage.cleanup',
        entityType: 'storage',
        after: { kind, items: chosen.map((i) => i.label), bytes },
        note: chosen.map((i) => i.label).join(', '),
      },
      now,
    );
  }
  return { deleted: chosen.length, bytes };
}

/** Everything the dashboard shows about storage. */
export async function storageStatus(deps: MonitoringDependencies, now: Date): Promise<StorageStatus> {
  const latest = await latestUsage(deps.db);
  return {
    measured_at: latest?.at ?? null,
    usage: latest?.usage ?? null,
    level: latest ? storageLevel(latest.usage.total, latest.usage.quota) : 'unknown',
    errors: await errorsSince(deps.db, now),
    cleanup: await cleanupSuggestions(deps, now),
  };
}
