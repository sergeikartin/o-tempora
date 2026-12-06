# packages/shared-types

The published dataset: `data-pipeline` writes it, `web` reads it. No source of its own — `src/index.ts` is hand-written TypeScript (types/constants), `src/data/*.json` is 100% pipeline-generated and never hand-edited (see the [pipeline conventions](../data-pipeline/docs/code-conventions.md)).

- No build step: `package.json`'s `main`/`types` point straight at `src/index.ts`, consumed as source by the other two workspaces via Vite/tsc's own resolution — no compile, no test suite here. `npm run lint --workspace packages/shared-types` (Biome, `src/data/` excluded) is the only check; the pre-commit hook runs it on staged files.

## `src/index.ts`

Shared contracts both other packages import rather than redefining:

- Entity types — `TimelineEntry` (lean Mark fields every lane shares: `id`, `slug`, `name`, `fameScore`, `tagline`, `row?`, `hasProfile?`) extended by `Person`, `Conflict`/`ConflictEvent` (`ConflictEntry` union), `Milestone` (`MilestonePeriod`/`MilestonePoint` union); `Period`/`PointInTime`/`YearMonth` for the two date shapes (see `GLOSSARY.md`'s **Mark**); `MarkDataset` (`{ people, conflicts, milestones }`)
- Detail & Profile types — `EntityDetails` (`description?`, `wikipediaUrl`, `image?`, `imageAttribution?`) and `DetailBucket` (`Record<string, EntityDetails>`) for lazy non-Profile buckets (`DETAIL_BUCKET_COUNT = 16`, `detailBucketForSlug`); `Profile` (`overview`, `keyMoments`, `interestingFacts`, resolved `connections`, plus `wikipediaUrl`, `image?`, `imageAttribution?`) and `ProfileConnection` for `profiles/<locale>/<slug>.json`
- Taxonomies — `CONFLICT_CATEGORIES`, `MILESTONE_CATEGORIES` + `MILESTONE_CATEGORY_TO_GROUP`, `REGIONS`, `OCCUPATION_DOMAINS`
- `DETAIL_LEVEL_FAME_SCORE_FLOORS` — the 4 per-lane Fame Score floors both data-pipeline (splits `marks.core` vs `marks.extended` at index 1 = Mainstream) and web (its Detail Level switch) read (`GLOSSARY.md`'s **Detail Level**, `docs/adr/0011-vertical-mark-detail-split-and-two-tier-chunks.md`)
- Layout constants (`AVG_CHAR_WIDTH_PX`, `REFERENCE_SCALE_PIXELS_PER_YEAR`, …) and helpers (`yearMonthToFractionalYear`, `wrapMarkLabelLines`) shared because data-pipeline's one-time row packing and web's live rendering must agree on the same numbers

## `src/data/`

Two Mark tiers per locale (`marks.core.json`, `marks.extended.json`, and `.ru` counterparts), each combining all three lanes (`people`, `conflicts`, `milestones`) without detail-panel prose or media. `details/<locale>/<0..f>.json` holds 16 slug-hashed buckets of `EntityDetails` for non-Profile entities; `profiles/<locale>/<slug>.json` holds one shipped Profile (with its own `wikipediaUrl`/image metadata) per Profiled entity per locale (`ru` requires an approved translation of the current English source), marked by `hasProfile` on the Mark row. Regenerated only via `data-pipeline`'s `publish-data` step (`packages/data-pipeline/AGENTS.md`) — never edit these directly.

## Data & attribution

`LICENSE-DATA.md` covers the dataset's own license terms (separate from the MIT-licensed source code) — see the root `README.md`.
