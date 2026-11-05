// Reading content records: text is { en, ar? } (only en is filled for now; CLAUDE.md → Language).
export const en = (value: unknown): string => (value as { en?: string } | null | undefined)?.en ?? '';

/** An alert shows while it has started and not ended. */
export function isActive(record: Readonly<Record<string, unknown>>, now = new Date()): boolean {
  const starts = typeof record.starts_at === 'string' ? Date.parse(record.starts_at) : null;
  const ends = typeof record.ends_at === 'string' ? Date.parse(record.ends_at) : null;
  return (starts === null || starts <= now.getTime()) && (ends === null || ends > now.getTime());
}

/** "120 m" or "1.4 km". */
export const formatDistance = (m: number): string =>
  m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
