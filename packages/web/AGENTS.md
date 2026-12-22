# packages/web

Frontend: React 19 + TypeScript + Vite + D3. Reads static JSON built by `packages/data-pipeline` (`dist/data/`, ensured automatically by `predev`/`prebuild`/`pretest`; `docs/adr/0012-pipeline-owns-built-dataset-artifact.md`) — no live/changing data. Lean Mark datasets load as 2 build-time-bundled chunks per locale (`marks.core` eager, `marks.extended` idle-prefetched/on-demand; `docs/adr/0011-vertical-mark-detail-split-and-two-tier-chunks.md`). Opening an entity fetches either its static `profiles/<locale>/<slug>.json` (when `hasProfile` is set) or its static Detail bucket `details/<locale>/<0..f>.json` from the same origin (`docs/adr/0024-static-runtime-details-and-retry-fallback.md`).

- Entry Points: `src/main.tsx` (timeline; app composition in `src/app/`), `src/landing.tsx` (landing page, `src/app/landing/`), and `src/profile.tsx` (Profile Page at `/<slug>/` & `/ru/<slug>/`, `src/app/profile/`, build-time shells via `vite-plugins/profile-shells.ts`)

## Build, Test & Verify

Scripts are in `package.json`; run them from the repo root with `--workspace packages/web`. Not obvious from there:

- Biome's config root is `packages/web`: invoke it through `npm run lint` / `lint:fix`, never via `npx biome` from another directory (it errors with "nested root configuration").
- Typecheck with `npm run typecheck` (`tsc -b`). `tsc --noEmit` checks nothing here: the root tsconfig is solution-style.
- The pre-commit hook (`.husky/pre-commit`) runs Biome on staged files, then typecheck and boundary checks (`lint:boundaries`, Steiger) for the packages you touched. Tests run in CI, so run `npm run test` yourself.
- `npm run a11y` runs axe at 1440/768/390 in both locales across the timeline, Filters Panel, Help and an open entity; it fails on anything not in `scripts/a11y-baseline.json`. Not in CI.
- `npm run shot -- --width 390 --step tap:100,170 --step eval:<js>` screenshots the built app (see `scripts/shot.mjs`); use it to check a UI change in the real app. `a11y` and `shot` need `npx playwright install chromium` once.

## Docs

- `docs/code-conventions.md` — FSD/React/styling rules, file organization
- `docs/timeline-rendering.md` — D3 timeline rendering mechanics (lanes, zoom, row assignment, Year Axis)
- `docs/design-tokens.md` — color palette, typography, radius scale
- `docs/adr/` — architecture decision records

