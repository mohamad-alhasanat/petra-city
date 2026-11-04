import { describe, expect, it } from 'vitest';
import { checkRecord, openSafetyQuestions } from './content-check.ts';
import type { PolygonGeometry } from './geo.ts';

const district: PolygonGeometry = {
  type: 'Polygon',
  coordinates: [
    [
      [35.4, 30.2],
      [35.5, 30.2],
      [35.5, 30.4],
      [35.4, 30.4],
      [35.4, 30.2],
    ],
  ],
};

const provenance = {
  source: 'Field recording',
  source_url: 'field:2026-11-02/point-12',
  verified_by: 'Mohamad',
  last_verified: '2026-11-02',
  confidence: 'confirmed',
};

const goodPlace = {
  id: 'place-1',
  status: 'published',
  name: { en: 'Sample place' },
  location: [35.45, 30.3],
  ...provenance,
};

const rules = (issues: { rule: string }[]) => issues.map((i) => i.rule);

describe('checkRecord', () => {
  it('passes a complete published record inside the district', () => {
    expect(checkRecord(goodPlace, district, 'place-1')).toEqual([]);
  });

  it('needs no source link for a field recording, as publishing does', () => {
    const { source_url: _link, ...withoutLink } = goodPlace as Record<string, unknown>;
    expect(checkRecord({ ...withoutLink, source_type: 'field' }, district, 'p')).toEqual([]);
    expect(checkRecord({ ...withoutLink, source_type: 'official' }, district, 'p')).toEqual([
      { record: 'p', rule: 'provenance', message: 'Missing source_url' },
    ]);
  });

  it('ignores drafts and records in review', () => {
    expect(checkRecord({ ...goodPlace, status: 'draft', name: { en: '[TBD]' } }, district, 'p')).toEqual([]);
    expect(checkRecord({ ...goodPlace, status: 'in_review', source: '' }, district, 'p')).toEqual([]);
  });

  it('flags [TBD] anywhere in a published record, with its path', () => {
    const issues = checkRecord({ ...goodPlace, notes: ['ok', 'opening hours [TBD]'] }, district, 'p');
    expect(issues).toEqual([{ record: 'p', rule: 'tbd', message: '[TBD] in notes[1]' }]);
  });

  it('flags missing or malformed provenance', () => {
    const noUrl: Record<string, unknown> = { ...goodPlace };
    delete noUrl.source_url;
    expect(rules(checkRecord(noUrl, district, 'p'))).toEqual(['provenance']);
    expect(rules(checkRecord({ ...goodPlace, last_verified: 'last week' }, district, 'p'))).toEqual(['provenance']);
    expect(rules(checkRecord({ ...goodPlace, confidence: 'sure' }, district, 'p'))).toEqual(['provenance']);
  });

  it('flags coordinates outside the district, in any geometry key', () => {
    const trail = {
      ...goodPlace,
      location: undefined,
      geometry: {
        type: 'LineString',
        coordinates: [
          [35.45, 30.3],
          [35.6, 30.3],
        ],
      },
    };
    const issues = checkRecord(trail, district, 't');
    expect(rules(issues)).toEqual(['outside_boundary']);
    expect(issues[0]?.message).toContain('geometry.coordinates[1]');
  });

  it('flags invalid coordinates but ignores number pairs outside geometry keys', () => {
    expect(rules(checkRecord({ ...goodPlace, location: [35.45, 300] }, district, 'p'))).toEqual([
      'invalid_coordinates',
    ]);
    expect(checkRecord({ ...goodPlace, price_range: [10, 20] }, district, 'p')).toEqual([]);
  });
});

describe('openSafetyQuestions', () => {
  it('lists open [safety] questions and ignores answered ones', () => {
    const md = [
      '## Open',
      '#### Q21 · Approved emergency numbers [safety]',
      '#### Q14 · GPX files',
      '## Answered',
      '#### Q99 · Old safety item [safety]',
    ].join('\n');
    expect(openSafetyQuestions(md)).toEqual(['Q21 · Approved emergency numbers [safety]']);
  });
});
