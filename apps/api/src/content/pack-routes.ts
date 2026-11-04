// The content pack in the dashboard (task 1.7):
//
//   GET  /content-pack               the version the app has now, what was left out and why, and recent versions
//   POST /content-pack/build         build a new version now (the owner; publishing does it automatically)
//   GET  /export/content.json        the current version as one JSON file
//   GET  /export/content.geojson     its places, services, events, experiences, points and segments, for GIS tools
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import { PACK_FILES } from '@petra-city/shared';
import type { LocalizedText, PackExclusion, PackManifest, PackStatus, Position } from '@petra-city/shared';
import { me, requirePermission, requireUser } from '../auth/guard.ts';
import { sendError } from '../http.ts';
import type { Storage } from '../storage/index.ts';
import { fromDbTime } from '../time.ts';
import type { PackBuilder } from './pack.ts';
import { PACK_PREFIX } from './pack.ts';
import { parseJson } from './rows.ts';

type Values = Record<string, unknown>;

export interface PackRouteDependencies {
  readonly db: Knex;
  readonly content: Storage;
  readonly pack: PackBuilder;
}

interface Notes {
  readonly reason?: string;
  readonly error?: string;
  readonly excluded?: PackExclusion[];
  readonly missing_media?: string[];
}

const notesOf = (value: unknown): Notes => {
  try {
    return (typeof value === 'string' ? JSON.parse(value) : (value ?? {})) as Notes;
  } catch {
    return {};
  }
};

/** A short, readable line for a version's notes in the dashboard. */
const noteLine = (notes: Notes): string | null => notes.error ?? notes.reason ?? null;

export function packRoutes({ db, content, pack }: PackRouteDependencies): Router {
  const router = express.Router();

  async function current() {
    const row = (await db('content_versions')
      .leftJoin('users', 'users.id', 'content_versions.published_by')
      .where('content_versions.status', 'published')
      .orderBy('content_versions.n', 'desc')
      .first('content_versions.*', 'users.name as by_name')) as Values | undefined;
    if (!row) return null;
    return { row, manifest: parseJson(row.manifest) as PackManifest, notes: notesOf(row.notes) };
  }

  /** The current version's files, read back from the content store. */
  async function currentFiles() {
    const found = await current();
    if (!found) return null;
    const files: Record<string, Values> = {};
    for (const name of PACK_FILES) {
      const bytes = await content.get(`${PACK_PREFIX}/v${found.manifest.version}/${name}.json`);
      files[name] = bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Values) : {};
    }
    return { manifest: found.manifest, files };
  }

  router.get('/content-pack', requireUser, async (_req, res) => {
    const found = await current();
    const rows = (await db('content_versions')
      .leftJoin('users', 'users.id', 'content_versions.published_by')
      .orderBy('content_versions.n', 'desc')
      .limit(10)
      .select('content_versions.*', 'users.name as by_name')) as Values[];
    const status: PackStatus = {
      current: found && {
        version: found.manifest.version,
        built_at: found.manifest.built_at,
        built_by: (found.row.by_name as string | null) ?? null,
        manifest_url: content.url(`${PACK_PREFIX}/manifest.json`),
        files: found.manifest.files,
        media: found.manifest.media.length,
        bytes:
          found.manifest.files.reduce((sum, f) => sum + f.bytes, 0) +
          found.manifest.media.reduce((sum, m) => sum + m.bytes, 0),
        excluded: found.notes.excluded ?? [],
        missing_media: found.notes.missing_media ?? [],
      },
      versions: rows.map((row) => ({
        version: Number(row.n),
        status: row.status as 'building' | 'published' | 'failed',
        at: fromDbTime(String(row.published_at ?? row.created_at)),
        by: (row.by_name as string | null) ?? null,
        bytes: row.bytes === null ? null : Number(row.bytes),
        notes: noteLine(notesOf(row.notes)),
      })),
    };
    res.json(status);
  });

  router.post('/content-pack/build', requirePermission('content.publish'), async (_req, res) => {
    const { user } = me(res);
    res.json(await pack.build(user.id, 'manual'));
  });

  router.get('/export/content.json', requireUser, async (_req, res) => {
    const found = await currentFiles();
    if (!found) return sendError(res, 404, 'not_found');
    res.attachment(`petra-city-content-v${found.manifest.version}.json`);
    res.type('application/json').send(`${JSON.stringify({ manifest: found.manifest, ...found.files }, null, 2)}\n`);
  });

  router.get('/export/content.geojson', requireUser, async (_req, res) => {
    const found = await currentFiles();
    if (!found) return sendError(res, 404, 'not_found');
    const features: Values[] = [];
    const text = (value: unknown) => (value as LocalizedText | null)?.en ?? null;
    for (const kind of ['places', 'amenities', 'events', 'activities'] as const) {
      for (const record of (found.files[kind]?.records as Values[] | undefined) ?? []) {
        const location = record.location as Position | null | undefined;
        if (!location) continue;
        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: location },
          properties: {
            kind,
            id: record.id,
            name: text(record.name) ?? text(record.title),
            category: record.category ?? record.type ?? record.kind ?? null,
            last_verified: record.last_verified ?? null,
            confidence: record.confidence ?? null,
          },
        });
      }
    }
    // Which trails walk each segment, by name.
    const trailsOfEdge = new Map<string, string[]>();
    for (const trail of (found.files.trails?.records as Values[] | undefined) ?? []) {
      for (const segment of (trail.segments as { edge_id: string }[] | undefined) ?? []) {
        trailsOfEdge.set(segment.edge_id, [...(trailsOfEdge.get(segment.edge_id) ?? []), text(trail.name) ?? '']);
      }
    }
    const closed = new Set(
      ((found.files.closures?.records as { edge_id: string }[] | undefined) ?? []).map((c) => c.edge_id),
    );
    const network = found.files.network as { edges?: Values[]; nodes?: Values[] };
    for (const edge of network.edges ?? []) {
      features.push({
        type: 'Feature',
        geometry: edge.geometry,
        properties: {
          kind: 'segment',
          id: edge.id,
          trails: trailsOfEdge.get(String(edge.id)) ?? [],
          length_m: edge.length_m,
          ascent_m: edge.ascent_m,
          descent_m: edge.descent_m,
          steps_count: edge.steps_count,
          difficulty: edge.difficulty,
          closed: closed.has(String(edge.id)),
        },
      });
    }
    for (const node of network.nodes ?? []) {
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: node.location },
        properties: { kind: 'point', id: node.id, type: node.type, name: text(node.name) },
      });
    }
    res.attachment(`petra-city-content-v${found.manifest.version}.geojson`);
    res.type('application/geo+json').send(`${JSON.stringify({ type: 'FeatureCollection', features }, null, 2)}\n`);
  });

  return router;
}
