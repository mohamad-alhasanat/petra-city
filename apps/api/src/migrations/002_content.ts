import type { Migration } from './helpers.ts';
import { contentColumns, createTable, id, lngLat, time } from './helpers.ts';

const DIFFICULTIES = ['easy', 'moderate', 'hard'];
const MEDIA_KINDS = ['image', 'audio'];

/** Sources, media, places, the trail network, services, events, experiences and alerts. */
export const migration: Migration = {
  name: '002_content',

  async up(knex) {
    await createTable(knex, 'sources', (t) => {
      id(t, 'id').primary();
      t.string('name', 200).notNullable();
      t.enu('type', ['field', 'official', 'licensed_guide', 'osm', 'viator', 'tripadvisor', 'google']).notNullable();
      t.string('url', 2048).nullable();
      t.date('terms_reviewed_at').nullable();
      t.text('notes').nullable();
      id(t, 'created_by').notNullable();
      time(t, 'created_at').notNullable();
      time(t, 'updated_at').notNullable();
      t.foreign('created_by').references('users.id');
    });

    await createTable(knex, 'media', (t) => {
      id(t, 'id').primary();
      t.enu('kind', MEDIA_KINDS).notNullable();
      // Each file is stored once, by its fingerprint (Q34).
      t.specificType('sha256', 'char(64)').notNullable().unique();
      t.string('storage_key', 512).notNullable();
      t.string('mime', 100).notNullable();
      t.bigInteger('bytes').unsigned().notNullable();
      t.integer('width').unsigned().nullable();
      t.integer('height').unsigned().nullable();
      t.decimal('duration_s', 8, 2).nullable();
      t.json('alt').nullable();
      t.enu('origin', ['real_photo', 'ai_generated']).notNullable();
      t.boolean('depicts_real_landmark').notNullable().defaultTo(false);
      t.boolean('artistic_label').notNullable().defaultTo(false);
      t.string('credit', 200).nullable();
      contentColumns(t);
    });

    await createTable(knex, 'places', (t) => {
      id(t, 'id').primary();
      t.json('name').notNullable();
      t.json('summary').nullable();
      t.json('description').nullable();
      t.enu('category', [
        'landmark',
        'village',
        'nature_viewpoint',
        'food',
        'accommodation',
        'visitor_center',
        'other',
      ]).notNullable();
      lngLat(t, true);
      t.string('official_url', 2048).nullable();
      t.json('hours').nullable();
      t.json('ticket_info').nullable();
      t.string('tripadvisor_location_id', 32).nullable();
      contentColumns(t);
    });

    await createTable(knex, 'place_media', (t) => {
      id(t, 'place_id').notNullable();
      id(t, 'media_id').notNullable();
      t.integer('position').unsigned().notNullable();
      t.enu('role', ['gallery', 'audio_guide']).notNullable();
      t.primary(['place_id', 'media_id', 'role']);
      t.foreign('place_id').references('places.id');
      t.foreign('media_id').references('media.id');
      t.index(['media_id']);
    });

    await createTable(knex, 'trail_nodes', (t) => {
      id(t, 'id').primary();
      t.enu('type', [
        'junction',
        'stairs_start',
        'stairs_end',
        'viewpoint',
        'water',
        'toilet',
        'first_aid',
        'safe_high_ground',
        'ar_waypoint',
      ]).notNullable();
      lngLat(t, false);
      t.decimal('elevation_m', 7, 1).nullable();
      t.json('name').nullable();
      id(t, 'photo_media_id').nullable();
      t.json('notes').nullable();
      contentColumns(t);
      t.foreign('photo_media_id').references('media.id');
      t.index(['type']);
    });

    await createTable(knex, 'trail_edges', (t) => {
      id(t, 'id').primary();
      id(t, 'from_node_id').notNullable();
      id(t, 'to_node_id').notNullable();
      // GeoJSON LineString, [lng, lat] positions.
      t.json('geometry').notNullable();
      t.decimal('length_m', 9, 1).nullable();
      t.decimal('ascent_m', 7, 1).nullable();
      t.decimal('descent_m', 7, 1).nullable();
      t.integer('steps_count').unsigned().nullable();
      t.enu('difficulty', DIFFICULTIES).nullable();
      t.enu('shade', ['none', 'partial', 'full']).nullable();
      t.boolean('stroller_ok').nullable();
      t.boolean('open').notNullable().defaultTo(true);
      t.json('notes').nullable();
      contentColumns(t);
      t.foreign('from_node_id').references('trail_nodes.id');
      t.foreign('to_node_id').references('trail_nodes.id');
      t.index(['from_node_id']);
      t.index(['to_node_id']);
    });

    await createTable(knex, 'trails', (t) => {
      id(t, 'id').primary();
      t.json('name').notNullable();
      t.json('summary').nullable();
      t.enu('difficulty', DIFFICULTIES).nullable();
      id(t, 'start_node_id').nullable();
      id(t, 'end_node_id').nullable();
      t.boolean('needs_guide').nullable();
      t.boolean('needs_extra_ticket').nullable();
      // Totals are computed by the API from the trail's segments, never typed by hand.
      t.decimal('length_m', 9, 1).nullable();
      t.decimal('ascent_m', 7, 1).nullable();
      t.decimal('descent_m', 7, 1).nullable();
      t.integer('steps_count').unsigned().nullable();
      t.integer('duration_min').unsigned().nullable();
      contentColumns(t);
      t.foreign('start_node_id').references('trail_nodes.id');
      t.foreign('end_node_id').references('trail_nodes.id');
    });

    await createTable(knex, 'trail_segments', (t) => {
      id(t, 'trail_id').notNullable();
      id(t, 'edge_id').notNullable();
      t.integer('position').unsigned().notNullable();
      t.enu('direction', ['forward', 'reverse']).notNullable();
      t.primary(['trail_id', 'position']);
      t.foreign('trail_id').references('trails.id');
      t.foreign('edge_id').references('trail_edges.id');
      t.index(['edge_id']);
    });

    await createTable(knex, 'trail_places', (t) => {
      id(t, 'trail_id').notNullable();
      id(t, 'place_id').notNullable();
      t.enu('role', ['start', 'along', 'end']).notNullable();
      t.primary(['trail_id', 'place_id']);
      t.foreign('trail_id').references('trails.id');
      t.foreign('place_id').references('places.id');
      t.index(['place_id']);
    });

    await createTable(knex, 'segment_closures', (t) => {
      id(t, 'id').primary();
      id(t, 'edge_id').notNullable();
      t.json('reason').notNullable();
      time(t, 'starts_at').notNullable();
      time(t, 'ends_at').nullable();
      id(t, 'created_by').notNullable();
      time(t, 'created_at').notNullable();
      time(t, 'reopened_at').nullable();
      t.foreign('edge_id').references('trail_edges.id');
      t.foreign('created_by').references('users.id');
      t.index(['edge_id']);
    });

    await createTable(knex, 'amenities', (t) => {
      id(t, 'id').primary();
      t.enu('type', [
        'toilet',
        'water',
        'first_aid',
        'atm',
        'pharmacy',
        'transport',
        'visitor_center',
        'sos',
      ]).notNullable();
      lngLat(t, true);
      t.json('name').notNullable();
      t.json('hours').nullable();
      t.json('notes').nullable();
      contentColumns(t);
    });

    await createTable(knex, 'events', (t) => {
      id(t, 'id').primary();
      t.json('title').notNullable();
      t.json('description').nullable();
      time(t, 'starts_at').nullable();
      time(t, 'ends_at').nullable();
      t.json('recurrence').nullable();
      id(t, 'place_id').nullable();
      lngLat(t, true);
      t.string('booking_url', 2048).nullable();
      t.json('price_info').nullable();
      contentColumns(t);
      t.foreign('place_id').references('places.id');
      t.index(['starts_at']);
    });

    await createTable(knex, 'activities', (t) => {
      id(t, 'id').primary();
      t.json('title').notNullable();
      t.json('description').nullable();
      t.enu('kind', [
        'petra_by_night',
        'cooking',
        'turkish_bath',
        'bedouin_dinner',
        'horses',
        'craft_workshop',
        'siq_experience',
        'viator_tour',
      ]).notNullable();
      t.string('provider', 200).nullable();
      id(t, 'place_id').nullable();
      lngLat(t, true);
      t.string('booking_url', 2048).nullable();
      t.string('viator_product_code', 64).nullable();
      t.integer('duration_min').unsigned().nullable();
      t.json('price_info').nullable();
      contentColumns(t);
      t.foreign('place_id').references('places.id');
    });

    await createTable(knex, 'alerts', (t) => {
      id(t, 'id').primary();
      t.enu('type', ['flood', 'heat', 'closure', 'other']).notNullable();
      t.enu('severity', ['info', 'warning', 'danger']).notNullable();
      t.json('title').notNullable();
      t.json('message').notNullable();
      t.json('scope').notNullable();
      time(t, 'starts_at').nullable();
      time(t, 'ends_at').nullable();
      time(t, 'push_sent_at').nullable();
      contentColumns(t);
    });
  },

  async down(knex) {
    for (const table of [
      'alerts',
      'activities',
      'events',
      'amenities',
      'segment_closures',
      'trail_places',
      'trail_segments',
      'trails',
      'trail_edges',
      'trail_nodes',
      'place_media',
      'places',
      'media',
      'sources',
    ]) {
      await knex.schema.dropTable(table);
    }
  },
};
