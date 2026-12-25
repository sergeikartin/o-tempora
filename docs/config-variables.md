# Config Variables

## Locale

Paraglide uses `['url', 'baseLocale']` in `packages/web/vite.config.ts`. Paths under `/ru/` select Russian and other paths use English. One `project.inlang/` config generates gitignored `src/shared/paraglide/`. The web scripts compile Paraglide before build, tests and typechecking so generated types exist before `tsc -b` (`dev` compiles via the Vite plugin).

## Detail Level

`DETAIL_LEVEL_FAME_SCORE_FLOORS` in `packages/shared-types` drives both the pipeline's two-tier Mark split (at Mainstream) and the frontend Detail Level filter. [Two-tier Mark/Detail split](adr/0011-vertical-mark-detail-split-and-two-tier-chunks.md)

- `packages/web/src/app/datasets.ts` loads `marks.core(.ru).json` (Levels 1+2 plus all profiled entities) eagerly at entry startup before first paint through an injectable `DatasetLoader` (`createViteDatasetLoader` in production, `createMemoryDatasetLoader` in tests). It idle-prefetches `marks.extended(.ru).json` (Levels 3+4 unprofiled entities) on normal connections; on Save-Data or `slow-2g`/`2g`, `marks.extended` loads on demand when switching Detail Level, typing in Search, mounting a Profile Page, or opening an off-level Entity Link.
- Non-Profile detail fields (`description`, `wikipediaUrl`, `image`, `imageAttribution`) load lazily from 16 FNV-1a slug-hashed buckets (`details/<locale>/<0..f>.json`) and cache per bucket. Profiled entities (`hasProfile: true`) carry their own media and Wikipedia fields inside `profiles/<locale>/<slug>.json`.
- `useLocaleDatasets` merges loaded tiers for the session. Any entity with `hasProfile: true` satisfies `meetsFameScoreFloor` from Mainstream downward while Legendary stays strictly fame-gated; opening an unprofiled entity below the active Detail Level raises Detail Level to the minimum tier that includes it. [Mainstream Profile inclusion](adr/0014-profile-first-era-jumps-and-mainstream-profile-inclusion.md) · [Auto-raising Detail Level](../packages/web/docs/adr/0027-unprofiled-entity-opens-raise-detail-level.md)
- Search runs directly over `marks.core` + `marks.extended` for the active Locale.

See [Observability](observability.md) for `VITE_GLITCHTIP_DSN`.
