// A restaurant's, a place to stay's or a transport service's types (Part 5, Q144 B): its list of up to 3, or, from a
// content pack made before, its one type.

/** A record's types, in the order the dashboard or the provider chose them. */
export function kindsOf(record: Readonly<Record<string, unknown>>): string[] {
  if (Array.isArray(record.kinds)) return record.kinds.filter((k): k is string => typeof k === 'string');
  return typeof record.kind === 'string' ? [record.kind] : [];
}
