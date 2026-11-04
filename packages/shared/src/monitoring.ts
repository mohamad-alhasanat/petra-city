// Storage monitoring (task 1.10; docs/HOSTING.md → Storage monitoring). The account shares its disk with the SIQ
// website; these levels warn before it fills up and stop new uploads before it is full.
import { z } from 'zod';

/** 70%: a warning in the dashboard; 85%: a strong warning and an email (Q47); 95%: new uploads are refused. */
export const STORAGE_LEVELS = { warning: 0.7, danger: 0.85, full: 0.95 } as const;
export type StorageLevel = 'ok' | 'warning' | 'danger' | 'full' | 'unknown';

export function storageLevel(
  totalBytes: number | null | undefined,
  quotaBytes: number | null | undefined,
): StorageLevel {
  if (!totalBytes || !quotaBytes) return 'unknown';
  const used = totalBytes / quotaBytes;
  if (used >= STORAGE_LEVELS.full) return 'full';
  if (used >= STORAGE_LEVELS.danger) return 'danger';
  if (used >= STORAGE_LEVELS.warning) return 'warning';
  return 'ok';
}

/** One measurement, in bytes (a row of `storage_usage`). */
export interface StorageBreakdown {
  /** App content versions (the JSON files the app downloads). */
  readonly content: number;
  /** Photos, published and drafts. */
  readonly images: number;
  /** Audio guides, published and drafts. */
  readonly audio: number;
  readonly database: number;
  readonly logs: number;
  readonly backups: number;
  /** The SIQ website and everything else on the account, including the app's own server files. */
  readonly other: number;
  readonly total: number;
  readonly quota: number | null;
}

/** Something the owner may delete, after confirming (never deleted automatically: CLAUDE.md). */
export interface CleanupItem {
  readonly id: string;
  readonly label: string;
  readonly bytes: number;
}

/** GET /storage */
export interface StorageStatus {
  readonly measured_at: string | null;
  readonly usage: StorageBreakdown | null;
  readonly level: StorageLevel;
  /** 503 and 508 answers over the last 7 days, from the subdomain's access logs. */
  readonly errors: { readonly since: string; readonly counts: Readonly<Record<'503' | '508', number>> };
  readonly cleanup: { readonly versions: readonly CleanupItem[]; readonly logs: readonly CleanupItem[] };
}

export const CLEANUP_KINDS = ['versions', 'logs'] as const;

/** POST /storage/cleanup: delete exactly these suggested items (the owner confirmed). */
export const CleanupRequestSchema = z.strictObject({
  kind: z.enum(CLEANUP_KINDS, { error: 'choice_required' }),
  items: z.array(z.string().min(1).max(300)).min(1).max(500),
});
export type CleanupRequest = z.infer<typeof CleanupRequestSchema>;

/** The answer after a cleanup. */
export interface CleanupResult {
  readonly deleted: number;
  readonly bytes: number;
  readonly status: StorageStatus;
}
