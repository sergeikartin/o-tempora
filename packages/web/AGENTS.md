# packages/web

Static React + Vite + D3 frontend reading JSON built by `packages/data-pipeline` (`dist/data/`, ensured by `predev`/`prebuild`/`pretest`; [ADR 0012](../../docs/adr/0012-pipeline-owns-built-dataset-artifact.md)). Lean Mark datasets load as two bundled chunks per locale (`marks.core` eager on Timeline & Profile/Overview pages, `marks.extended` idle-prefetched or on demand; [ADR 0011](../../docs/adr/0011-vertical-mark-detail-split-and-two-tier-chunks.md)). Profile Pages fetch same-origin `profiles/<locale>/<slug>.json`, while Overview Pages (`/entry/?s=<slug>`) fetch Detail buckets `details/<locale>/<0..f>.json` ([ADR 0024](docs/adr/0024-static-runtime-details-and-retry-fallback.md), [ADR 0015](../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md)).

- Entry points: `src/main.tsx` (fixed-scale Profiles-only Global Timeline at `/timeline/` and `/ru/timeline/`, `src/app/`), `src/landing.tsx` (Landing Page at `/` and `/ru/`, `src/app/landing/`), `src/profiles.tsx` (curated Profiles Directory at `/profiles/` and `/ru/profiles/`, `src/app/profiles/`), `src/profile.tsx` (shared entry for curated Profile Pages at `/<slug>/` and `/ru/<slug>/` via `vite-plugins/profile-shells.ts`, and `noindex` Overview Pages at `/entry/` and `/ru/entry/`, `src/app/profile/`).

## Build, Test & Verify

Scripts live in `package.json`; run from the repo root with `--workspace packages/web`. Non-obvious gotchas:

- Run Biome via `npm run lint` / `lint:fix` — its config root is `packages/web`, so `npx biome` from another directory fails with "nested root configuration".
- Typecheck via `npm run typecheck` (`tsc -b`); `tsc --noEmit` checks nothing against the solution-style root tsconfig.
- `.husky/pre-commit` runs Biome on staged files plus `typecheck` and `lint:boundaries` (Steiger) for touched packages; it skips tests, so run `npm run test` yourself.
- `npm run a11y` runs axe across viewports, locales, Landing, Global Timeline states, Profile Pages, and Overview Pages against `scripts/a11y-baseline.json` (not in CI).
- `npm run shot -- --width 390 --step tap:100,170 --step eval:<js>` screenshots the built app (`scripts/shot.mjs`) for visual verification. Both `a11y` and `shot` need `npx playwright install chromium` once.

## Docs

| Doc | Read when |
|---|---|
| [docs/code-conventions.md](docs/code-conventions.md) | Adding/moving files, styling, or managing state (mini-FSD layers, CSS Modules, data loading) |
| [docs/timeline-rendering.md](docs/timeline-rendering.md) | Changing D3 joins, scrolling, Year Axis, Scrubber, or era-lens navigation |
| [docs/design-tokens.md](docs/design-tokens.md) | Touching colors, typography, opacity, motion, or border radii |
| [docs/adr/](docs/adr/) | Making or superseding a `web`-scoped architectural decision |
