# Content records

JSON files here (one record, an array of records, or `{ "records": [...] }`) are checked by `pnpm check:content`.
From Phase 1 the dashboard's published content pack is checked the same way before it is built.

Every published record needs `source`, `source_url`, `verified_by`, `last_verified` (YYYY-MM-DD) and
`confidence` (`confirmed` | `needs_check`), must not contain `[TBD]`, and all coordinates (`[lng, lat]`
under `location`, `position`, `coordinates`, `geometry`, `path`, `points` or `line`) must be inside
`data/boundary/petra-district.geojson`.
