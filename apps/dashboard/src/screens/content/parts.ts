// Form values ⇄ records for trail points and segments (task 1.5b). Every value in a form is a string; empty is null.
import type { LocalizedText, TrailEdge, TrailNode } from '@petra-city/shared';

export type PartValues = Record<string, string>;

const yesNo = (value: boolean | null) => (value === null ? '' : value ? 'yes' : 'no');
const fromYesNo = (value: string) => (value === 'yes' ? true : value === 'no' ? false : null);
const num = (value: number | null) => (value === null ? '' : String(value));
const toNum = (value: string) => {
  if (value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : value; // not a number: sent as typed, so the API names the problem
};
const text = (value: LocalizedText | null) => value?.en ?? '';
const toText = (value: string, before: LocalizedText | null) =>
  value.trim() === '' ? null : { ...(before ?? {}), en: value };

interface Provenanced {
  source_id: string | null;
  source_url: string | null;
  verified_by: string | null;
  last_verified: string | null;
  confidence: string;
}

const provenanceForm = (r: Provenanced): PartValues => ({
  source_id: r.source_id ?? '',
  source_url: r.source_url ?? '',
  verified_by: r.verified_by ?? '',
  last_verified: r.last_verified ?? '',
  confidence: r.confidence,
});

const provenanceData = (v: PartValues) => ({
  source_id: v.source_id || null,
  source_url: v.source_url || null,
  verified_by: v.verified_by || null,
  last_verified: v.last_verified || null,
  confidence: v.confidence || 'needs_check',
});

export const edgeForm = (e: TrailEdge): PartValues => ({
  steps_count: num(e.steps_count),
  difficulty: e.difficulty ?? '',
  shade: e.shade ?? '',
  stroller_ok: yesNo(e.stroller_ok),
  ascent_m: num(e.ascent_m),
  descent_m: num(e.descent_m),
  notes: text(e.notes),
  ...provenanceForm(e),
});

export const edgeData = (v: PartValues, e: TrailEdge) => ({
  steps_count: toNum(v.steps_count ?? ''),
  difficulty: v.difficulty || null,
  shade: v.shade || null,
  stroller_ok: fromYesNo(v.stroller_ok ?? ''),
  ascent_m: toNum(v.ascent_m ?? ''),
  descent_m: toNum(v.descent_m ?? ''),
  notes: toText(v.notes ?? '', e.notes),
  ...provenanceData(v),
});

export const nodeForm = (n: TrailNode): PartValues => ({
  type: n.type,
  photo_media_id: n.photo_media_id ?? '',
  name: text(n.name),
  notes: text(n.notes),
  ...provenanceForm(n),
});

export const nodeData = (v: PartValues, n: TrailNode) => ({
  type: v.type,
  photo_media_id: v.photo_media_id || null,
  name: toText(v.name ?? '', n.name),
  notes: toText(v.notes ?? '', n.notes),
  ...provenanceData(v),
});
