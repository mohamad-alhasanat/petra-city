// A listing's second and third versions in the dashboard's form (Stage F5): kept as the JSON text of their boxes, as
// typed (so "12." or "09:00, " can be typed on), and turned into what the API takes only when the form is sent or
// previewed. The first version is the listing's own boxes (version_name, duration_min, price_fils…).
import { formatJod, newVersionId, versionsOf } from '@petra-city/shared';

/** A further version as typed: every box as text. */
export interface VersionBoxes {
  readonly id: string;
  readonly name: string;
  readonly duration: string;
  readonly unit: string;
  readonly price: string;
  readonly child: string;
  readonly group: string;
  readonly times: string;
  readonly places: string;
  readonly most: string;
}

const numberText = (n: number | null) => (n === null ? '' : String(n));
const filsText = (n: number | null) => (n === null ? '' : formatJod(n));

/** A new, empty version; it takes the first one's length and how its price counts. */
export const newVersionBoxes = (duration: string, unit: string): VersionBoxes => ({
  id: newVersionId(),
  name: '',
  duration,
  unit,
  price: '',
  child: '',
  group: '',
  times: '',
  places: '',
  most: '',
});

/** A record's further versions as the form's text ('' when it has none). */
export function versionsFormText(record: Readonly<Record<string, unknown>> | null): string {
  const extras = record ? versionsOf(record).slice(1) : [];
  if (extras.length === 0) return '';
  const boxes: VersionBoxes[] = extras.map((v) => ({
    id: v.id ?? newVersionId(),
    name: v.name ?? '',
    duration: numberText(v.duration_min),
    unit: v.price_unit ?? '',
    price: filsText(v.price_fils),
    child: filsText(v.child_price_fils),
    group: numberText(v.group_size),
    times: v.start_times.join(', '),
    places: numberText(v.places),
    most: numberText(v.max_guests),
  }));
  return JSON.stringify(boxes);
}

/** The form's text as boxes; [] when empty or unreadable. */
export function versionBoxesOf(text: string): VersionBoxes[] {
  if (text.trim() === '') return [];
  try {
    const list = JSON.parse(text) as unknown;
    return Array.isArray(list) ? (list as VersionBoxes[]) : [];
  } catch {
    return [];
  }
}

export const versionBoxesText = (list: readonly VersionBoxes[]): string =>
  list.length === 0 ? '' : JSON.stringify(list);

/** A box's number, the typed text when it is not one (the API names the problem), or null when empty. */
const numberOf = (text: string): number | string | null =>
  text.trim() === '' ? null : Number.isFinite(Number(text)) ? Number(text) : text;
/** JOD with up to 3 decimals, in fils. */
const filsOf = (text: string): number | string | null => {
  if (text.trim() === '') return null;
  const jod = Number(text.trim().replace(',', '.'));
  return Number.isFinite(jod) ? Math.round(jod * 1000) : text;
};

/** The further versions as the API takes them; null when there are none. */
export function versionsData(text: string): Record<string, unknown>[] | null {
  const boxes = versionBoxesOf(text);
  if (boxes.length === 0) return null;
  return boxes.map((v) => ({
    id: v.id,
    name: v.name,
    duration_min: numberOf(v.duration),
    price_fils: filsOf(v.price),
    price_unit: v.unit || null,
    child_price_fils: filsOf(v.child),
    group_size: numberOf(v.group),
    start_times: v.times.split(/[\s,]+/).filter(Boolean),
    places: numberOf(v.places),
    max_guests: numberOf(v.most),
  }));
}
