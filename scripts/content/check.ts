// pnpm check:content [--release]
//
// Checks every published content record under data/content/ (JSON files holding one record,
// an array of records, or { "records": [...] }):
// - no [TBD] anywhere,
// - all provenance fields present (source, source_url, verified_by, last_verified, confidence),
// - every coordinate inside data/boundary/petra-district.geojson.
// With --release it also fails while any [safety] question in docs/OPEN_QUESTIONS.md is open.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkRecord, openSafetyQuestions } from '../../packages/shared/src/index.ts';
import type { AreaGeometry, CheckIssue } from '../../packages/shared/src/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const release = process.argv.includes('--release');

const boundaryFile = JSON.parse(readFileSync(join(root, 'data', 'boundary', 'petra-district.geojson'), 'utf8')) as {
  features: { properties: { confidence?: string }; geometry: AreaGeometry }[];
};
const district = boundaryFile.features[0];
if (!district) throw new Error('data/boundary/petra-district.geojson has no feature');

function jsonFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return jsonFiles(full);
    return name.endsWith('.json') ? [full] : [];
  });
}

const issues: CheckIssue[] = [];
let recordCount = 0;
let publishedCount = 0;

for (const file of jsonFiles(join(root, 'data', 'content'))) {
  const rel = relative(root, file).replaceAll('\\', '/');
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const records = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { records?: unknown }).records)
      ? (parsed as { records: unknown[] }).records
      : [parsed];
  records.forEach((record, i) => {
    recordCount += 1;
    const id = (record as { id?: unknown })?.id;
    if ((record as { status?: unknown })?.status === 'published') publishedCount += 1;
    issues.push(...checkRecord(record, district.geometry, `${rel}${typeof id === 'string' ? ` (${id})` : `[${i}]`}`));
  });
}

if (release) {
  if (district.properties.confidence !== 'confirmed') {
    issues.push({
      record: 'data/boundary/petra-district.geojson',
      rule: 'provenance',
      message: 'Boundary is not confirmed',
    });
  }
  const openQuestions = readFileSync(join(root, 'docs', 'OPEN_QUESTIONS.md'), 'utf8');
  for (const question of openSafetyQuestions(openQuestions)) {
    issues.push({ record: 'docs/OPEN_QUESTIONS.md', rule: 'open_safety_question', message: question });
  }
}

console.log(
  `check:content${release ? ' --release' : ''}: ${recordCount} record(s), ${publishedCount} published, ${issues.length} issue(s)`,
);
for (const issue of issues) console.log(`  ✗ [${issue.rule}] ${issue.record}: ${issue.message}`);
if (issues.length > 0) process.exit(1);
