// Reading recordings. The files below are made-up test files, not recordings of any place.
import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';
import { parseTrack } from './track.ts';

const parse = (text: string) => new DOMParser().parseFromString(text, 'text/xml') as unknown as Document;

const GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Test" xmlns="http://www.topografix.com/GPX/1/1">
  <trk><name>Test</name>
    <trkseg>
      <trkpt lat="30.3200" lon="35.4400"><ele>1000</ele><time>2026-11-04T10:00:00Z</time></trkpt>
      <trkpt lat="30.3201" lon="35.4401"><ele>1001</ele><time>2026-11-04T10:00:05Z</time></trkpt>
    </trkseg>
    <trkseg>
      <trkpt lat="30.3202" lon="35.4402"><time>2026-11-04T10:00:10Z</time></trkpt>
      <trkpt lat="30.3203" lon="35.4403"><time>2026-11-04T10:00:15Z</time></trkpt>
    </trkseg>
  </trk>
</gpx>`;

const KML = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>Test</name>
  <LineString><coordinates>35.44,30.32,0 35.441,30.321,0 35.442,30.322,0</coordinates></LineString>
</Placemark></Document></kml>`;

describe('reading recordings', () => {
  it('reads every track segment of a GPX file in order, with times', () => {
    const points = parseTrack(GPX, 'walk.gpx', parse);
    expect(points).toHaveLength(4);
    expect(points?.[0]).toEqual({ lng: 35.44, lat: 30.32, time: Date.parse('2026-11-04T10:00:00Z') });
    expect(points?.[2]?.time).toBe(Date.parse('2026-11-04T10:00:10Z'));
  });

  it('reads a KML line without times', () => {
    const points = parseTrack(KML, 'walk.kml', parse);
    expect(points).toHaveLength(3);
    expect(points?.every((p) => p.time === null)).toBe(true);
  });

  it('finds nothing in a file without a track', () => {
    expect(parseTrack('<gpx version="1.1"></gpx>', 'empty.gpx', parse)).toBeNull();
  });
});
