# packages/shared-types

Shared TypeScript contracts and constants imported by both `data-pipeline` and `web`. Hand-written `src/index.ts` only — built dataset JSON lives in `packages/data-pipeline/dist/data/` (`docs/adr/0012-pipeline-owns-built-dataset-artifact.md`).

- No build step: `package.json`'s `main`/`types` point straight at `src/index.ts`, consumed as source by the other two workspaces via Vite/tsc's own resolution — no compile, no test suite here. `npm run lint --workspace packages/shared-types` (Biome) is the only check; the pre-commit hook runs it on staged files.

## `src/index.ts`

Shared contracts both other packages import rather than redefining:

- Entity types — lean Mark fields every lane shares (`id`, `slug`, `name`, `fameScore`, `tagline`, `row?`, `hasProfile?`) extended by `Person`, `Conflict` (period/point union), and `Milestone` (period/point union with `categoryGroup: MilestoneCategoryGroup`); `Period`/`YearMonth` for the two date shapes (see `GLOSSARY.md`'s **Mark**); `MarkDataset` (`{ people, conflicts, milestones }`)
- Detail & Profile types — `EntityDetails` (`description?`, `wikipediaUrl`, `image?`, `imageAttribution?`) and `DetailBucket` (`Record<string, EntityDetails>`) for lazy non-Profile buckets (`DETAIL_BUCKET_COUNT = 16`, `detailBucketForSlug`); `Profile` (`overview`, `keyMoments` with optional `at: YearMonth` / `period: { start: YearMonth; end: YearMonth }`, `interestingFacts`, resolved `connections`, precomputed `backlinks?`, plus `wikipediaUrl`, `image?`, `imageAttribution?`) and `ProfileConnection` for `profiles/<locale>/<slug>.json`
- Taxonomies — `MILESTONE_CATEGORY_GROUPS`, `REGIONS`, `OCCUPATION_DOMAINS` (leaf curation taxonomies live inside `packages/data-pipeline/src/curated-categories.ts`)
- `DETAIL_LEVEL_FAME_SCORE_FLOORS` and `isGlobalTimelineEligible` — the 4 per-lane Fame Score floors both data-pipeline (packs rows by tier and splits `marks.core` vs `marks.extended` at index 1 = Mainstream) and web (caps the Global Timeline to L1+L2 curated Profiles) read (`GLOSSARY.md`'s **Detail Level**, `docs/adr/0011-vertical-mark-detail-split-and-two-tier-chunks.md`, `docs/adr/0016-cap-global-timeline-to-mainstream-profiles.md`)
- Layout constants (`AVG_CHAR_WIDTH_PX`, `REFERENCE_SCALE_PIXELS_PER_YEAR`, …) and helpers (`yearMonthToFractionalYear`, `wrapMarkLabelLines`) shared because data-pipeline's one-time row packing and web's live rendering must agree on the same numbers

## Data & attribution

`LICENSE-DATA.md` covers the dataset's own license terms (separate from the MIT-licensed source code) — see the root `README.md`.
