# Config Variables

## Locale

Paraglide uses `['url', 'baseLocale']` in `packages/web/vite.config.ts`. Paths under `/ru/` select Russian and other paths use English. One `project.inlang/` config generates gitignored `src/shared/paraglide/`. The web scripts compile Paraglide before dev, build, tests and typechecking so generated types exist before `tsc -b`.

## Detail Level

`DETAIL_LEVEL_FAME_SCORE_FLOORS` in `packages/shared-types` drives dataset splitting and the frontend filter. Files `<lane>.detail<N>.json` and `<lane>.detail<N>.ru.json` contain the entities added at that level.

- `locale-datasets.ts` loads levels 1 and 2 before the timeline’s first paint. It prefetches level 3 at idle except on Save-Data or `slow-2g`/`2g` connections. A request for level 4 also starts level 3.
- The Detail Level switch requests its selected level. Profiled entities carry their own timeline record and mark-only data for their Connections inside `profiles/<locale>/<slug>.json`, indexed by a small bundled `profile-slugs` manifest so cold Entity Links and Search picks to Profiled entities skip deeper delta chunks. Non-Profile Entity Links, Search picks and Connections request the needed deeper delta chunk without changing the active Detail Level.
- `use-detail-level-datasets.ts` merges loaded deltas and keeps them in memory for the session. The active Fame Score floor controls baseline timeline density, while the active Selection and its Profile Connections surface regardless of Detail Level. Deep Cut also includes curated People such as Mary Shelley. [Deep Cut exceptions](adr/0010-deep-cut-includes-curated-people.md)
- The first non-empty Search query requests `search-index.json` or `search-index.ru.json` for the active Locale. The index covers all entries eligible at Deep Cut and is cached for the visit.

## Web debug controls

`hasFeatureFlag(name)` checks the URL query for a developer flag. The current UI uses none. Dev builds expose `window.__setFameScoreFloors({ people, conflicts, milestones })` in the browser console and accept any subset of lanes.

See [Observability](observability.md) for `VITE_GLITCHTIP_DSN`.
