# Config Variables

## Locale

Paraglide uses `['url', 'baseLocale']` in `packages/web/vite.config.ts`. Paths under `/ru/` select Russian and other paths use English. One `project.inlang/` config generates gitignored `src/shared/paraglide/`. The web scripts compile Paraglide before build, tests and typechecking so generated types exist before `tsc -b` (`dev` compiles via the Vite plugin).

## Detail Level

`DETAIL_LEVEL_FAME_SCORE_FLOORS` in `packages/shared-types` drives both the pipeline's two-tier Mark split (at Mainstream) and the frontend Detail Level filter. [Two-tier Mark/Detail split](adr/0011-vertical-mark-detail-split-and-two-tier-chunks.md)

- `src/app/datasets.ts` loads `marks.core(.ru).json` (Levels 1+2) eagerly at entry startup before first paint through an injectable `DatasetLoader` (`createViteDatasetLoader` in production, `createMemoryDatasetLoader` in tests). It idle-prefetches `marks.extended(.ru).json` (Levels 3+4) on normal connections; on Save-Data or `slow-2g`/`2g`, `marks.extended` loads on demand when switching Detail Level, typing in Search, mounting a Profile Page, or opening an off-level Entity Link or Connection.
- Non-Profile detail fields (`description`, `wikipediaUrl`, `image`, `imageAttribution`) load lazily from 16 FNV-1a slug-hashed buckets (`details/<locale>/<0..f>.json`) and cache per bucket. Profiled entities (`hasProfile: true`) carry their own media and Wikipedia fields inside `profiles/<locale>/<slug>.json`.
- `useLocaleDatasets` merges loaded tiers for the session. The active Fame Score floor controls baseline timeline density, while the active Selection and its Profile Connections surface regardless of Detail Level. Deep Cut also includes curated People such as Mary Shelley. [Deep Cut exceptions](adr/0010-deep-cut-includes-curated-people.md)
- Search runs directly over `marks.core` + `marks.extended` for the active Locale.

## Web debug controls

`hasFeatureFlag(name)` checks the URL query for a developer flag. The current UI uses none. Dev builds expose `window.__setFameScoreFloors({ people, conflicts, milestones })` in the browser console and accept any subset of lanes.

See [Observability](observability.md) for `VITE_GLITCHTIP_DSN`.
