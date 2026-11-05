import { describe, expect, it } from 'vitest';
import type { PackManifest } from '@petra-city/shared';
import { mediaFileName, planSync } from './plan.ts';

const manifest: PackManifest = {
  schema: 1,
  version: 3,
  built_at: '2026-11-05T10:00:00.000Z',
  files: [
    { name: 'places', url: 'https://example.test/content/v3/places.json', sha256: 'p3', bytes: 10, records: 1 },
    { name: 'trails', url: 'https://example.test/content/v3/trails.json', sha256: 't1', bytes: 10, records: 1 },
  ],
  media: [
    {
      id: 'a',
      kind: 'image',
      url: 'https://example.test/content/media/aaa.webp',
      sha256: 'aaa',
      mime: 'image/webp',
      bytes: 5,
    },
    {
      id: 'b',
      kind: 'audio',
      url: 'https://example.test/content/media/bbb.mp3',
      sha256: 'bbb',
      mime: 'audio/mpeg',
      bytes: 9,
    },
    {
      id: 'c',
      kind: 'image',
      url: 'https://example.test/content/media/ccc.webp',
      sha256: 'ccc',
      mime: 'image/webp',
      bytes: 5,
    },
  ],
};

describe('the content download', () => {
  it('fetches only the files and photos that changed, and drops media no longer used', () => {
    const plan = planSync(
      {
        files: { places: 'p2', trails: 't1' },
        media: { a: { sha256: 'aaa', downloaded: true }, old: { sha256: 'zzz', downloaded: true } },
      },
      manifest,
    );
    expect(plan.tooNew).toBe(false);
    expect(plan.files.map((f) => f.name)).toEqual(['places']);
    // Photos only: audio waits until the visitor asks for it.
    expect(plan.download.map((m) => m.id)).toEqual(['c']);
    expect(plan.remove).toEqual(['old']);
  });

  it('downloads everything the first time', () => {
    const plan = planSync({ files: {}, media: {} }, manifest);
    expect(plan.files).toHaveLength(2);
    expect(plan.download.map((m) => m.id)).toEqual(['a', 'c']);
  });

  it('keeps what the phone has when the content needs a newer app', () => {
    expect(planSync({ files: {}, media: {} }, { ...manifest, schema: 2 as 1 })).toMatchObject({
      tooNew: true,
      files: [],
    });
  });

  it('names a media file by its fingerprint', () => {
    expect(mediaFileName({ sha256: 'abc', url: 'https://example.test/content/media/abc.webp' })).toBe('abc.webp');
  });
});
