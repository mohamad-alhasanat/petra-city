import { containsPosition } from './boundary.ts';
import type { AreaGeometry, Position } from './geo.ts';
import { isValidPosition } from './geo.ts';

/** Marker for temporary content. A published record must never contain it. */
export const TBD_MARKER = '[TBD]';

export const PROVENANCE_FIELDS = ['source', 'source_url', 'verified_by', 'last_verified', 'confidence'] as const;
export const CONFIDENCE_VALUES = ['confirmed', 'needs_check'] as const;

/** Keys whose values hold coordinates. Other numeric pairs (price ranges, sizes…) are ignored. */
const GEO_KEYS = new Set(['location', 'position', 'coordinates', 'geometry', 'path', 'points', 'line']);

export type CheckRule = 'tbd' | 'provenance' | 'outside_boundary' | 'invalid_coordinates' | 'open_safety_question';

export interface CheckIssue {
  readonly record: string;
  readonly rule: CheckRule;
  readonly message: string;
}

type JsonObject = Record<string, unknown>;
const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Paths (like `name.en`) of every string that contains the [TBD] marker. */
function findTbd(value: unknown, path: string, found: string[]): void {
  if (typeof value === 'string') {
    if (value.includes(TBD_MARKER)) found.push(path || '(value)');
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => findTbd(item, `${path}[${i}]`, found));
  } else if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) findTbd(item, path ? `${path}.${key}` : key, found);
  }
}

const looksLikePair = (value: unknown): value is [unknown, unknown] =>
  Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === 'number');

/** Every [lng, lat] pair found under a coordinate key, with its path. Invalid pairs are reported separately. */
function collectPositions(
  value: unknown,
  path: string,
  insideGeoKey: boolean,
  out: { valid: { path: string; position: Position }[]; invalid: string[] },
): void {
  if (insideGeoKey && looksLikePair(value)) {
    if (isValidPosition(value)) out.valid.push({ path, position: value });
    else out.invalid.push(path);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => collectPositions(item, `${path}[${i}]`, insideGeoKey, out));
  } else if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      collectPositions(item, path ? `${path}.${key}` : key, insideGeoKey || GEO_KEYS.has(key), out);
    }
  }
}

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

/**
 * Checks one content record. Only records with `status: "published"` are checked;
 * drafts and records in review may still be incomplete.
 */
export function checkRecord(record: unknown, boundary: AreaGeometry, label: string): CheckIssue[] {
  if (!isObject(record)) return [{ record: label, rule: 'provenance', message: 'Record is not an object' }];
  if (record.status !== 'published') return [];

  const issues: CheckIssue[] = [];

  const tbd: string[] = [];
  findTbd(record, '', tbd);
  for (const path of tbd) issues.push({ record: label, rule: 'tbd', message: `${TBD_MARKER} in ${path}` });

  for (const field of PROVENANCE_FIELDS) {
    // A field recording has no web page (the same rule as publishing in content.ts).
    if (field === 'source_url' && record.source_type === 'field') continue;
    if (!isNonEmptyString(record[field])) {
      issues.push({ record: label, rule: 'provenance', message: `Missing ${field}` });
    }
  }
  if (isNonEmptyString(record.last_verified) && !ISO_DATE.test(record.last_verified)) {
    issues.push({ record: label, rule: 'provenance', message: `last_verified is not a YYYY-MM-DD date` });
  }
  if (isNonEmptyString(record.confidence) && !(CONFIDENCE_VALUES as readonly string[]).includes(record.confidence)) {
    issues.push({ record: label, rule: 'provenance', message: `confidence must be confirmed or needs_check` });
  }

  const positions = { valid: [] as { path: string; position: Position }[], invalid: [] as string[] };
  collectPositions(record, '', false, positions);
  for (const path of positions.invalid) {
    issues.push({ record: label, rule: 'invalid_coordinates', message: `Invalid [lng, lat] at ${path}` });
  }
  for (const { path, position } of positions.valid) {
    if (!containsPosition(boundary, position)) {
      issues.push({
        record: label,
        rule: 'outside_boundary',
        message: `[${position.join(', ')}] at ${path} is outside Petra District`,
      });
    }
  }
  return issues;
}

/**
 * Titles of [safety] questions that are still open in docs/OPEN_QUESTIONS.md.
 * Everything before the "## Answered" heading counts as open.
 */
export function openSafetyQuestions(openQuestionsMarkdown: string): string[] {
  const [open = ''] = openQuestionsMarkdown.split(/^## Answered\b/m);
  return open
    .split('\n')
    .filter((line) => line.startsWith('#### ') && line.includes('[safety]'))
    .map((line) => line.replace(/^#### /, '').trim());
}
