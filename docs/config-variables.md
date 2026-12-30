# Config Variables

## Locale

Paraglide uses `['url', 'baseLocale']` in `packages/web/vite.config.ts`. Paths under `/ru/` select Russian and other paths use English. One `project.inlang/` config generates gitignored `src/shared/paraglide/`. The web scripts compile Paraglide before build, tests and typechecking so generated types exist before `tsc -b` (`dev` compiles via the Vite plugin).

## Dataset Chunks & Detail Buckets

`DETAIL_LEVEL_FAME_SCORE_FLOORS` in `packages/shared-types` defines the four Detail Level floors used for row packing, the data-pipeline's two-tier Mark split (`marks.core` at index 1 = Mainstream plus all profiled entities; `marks.extended` for remaining unprofiled entities), and the Global Timeline's L1+L2 cap (`isGlobalTimelineEligible`). [Two-tier Mark/Detail split](adr/0011-vertical-mark-detail-split-and-two-tier-chunks.md) · [Overview Pages & Profiles-only Timeline](adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md) · [L1+L2 Global Timeline cap](adr/0016-cap-global-timeline-to-mainstream-profiles.md)

- `packages/web/src/app/datasets.ts` loads `marks.core(.ru).json` eagerly at Timeline and Profile/Overview entry startup through an injectable `DatasetLoader` (`createViteDatasetLoader` in production, `createMemoryDatasetLoader` in tests). On the Landing Page, datasets stay unloaded until the visitor focuses or types in Search.
- `marks.extended(.ru).json` idle-prefetches on normal connections (after `marks.core`), or loads on demand when focusing/typing in Search, mounting a Profile or Overview Page, or arriving at `/timeline/?e=<unprofiled-slug>`.
- Non-Profile detail fields (`description`, `wikipediaUrl`, `image`, `imageAttribution`) load lazily from 16 FNV-1a slug-hashed buckets (`details/<locale>/<0..f>.json`) and cache per bucket on Overview Pages. Profiled entities (`hasProfile: true`) carry their own media and Wikipedia fields inside `profiles/<locale>/<slug>.json`.
- The Global Timeline renders L1+L2 curated Profiles (`isGlobalTimelineEligible`) plus at most one pinned entity from `/timeline/?e=<slug>`, filtered by Occupation, Region, and Conflicts & Milestones.
- Global Search runs directly over `marks.core` + `marks.extended` for the active Locale, ignoring active Timeline filters.

See [Observability](observability.md) for `VITE_GLITCHTIP_DSN`.
