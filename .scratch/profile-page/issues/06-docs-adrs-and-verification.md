Type: task
Status: resolved
Blocked by: 04, 05

Record architectural decisions, update living docs, and run end-to-end visual, accessibility, and build verification across English and Russian.

Spec: [../spec.md](../spec.md)

## Acceptance Criteria

- [x] Record ADRs:
  - Root ADR for dedicated root-level Profile Page routes (`/<slug>/`, `/ru/<slug>/`) replacing `DetailPanel` for profiled People, with reserved-path collision guard (updating/amending `docs/adr/0007` and `docs/adr/0009` as needed).
  - `data-pipeline` ADR for precomputed incoming `backlinks` and structured `KeyMoment` years in shipped Profile JSONs.
  - `web` ADR for build-time per-profile HTML shells on Vite MPA and shared timeline primitives.
- [x] Update living docs: `GLOSSARY.md`, `docs/product-scope.md`, `docs/deployment.md`, `docs/observability.md` (if tracking Profile Page events), `packages/web/DESIGN.md`, `packages/web/docs/timeline-rendering.md`, `packages/web/AGENTS.md`, `packages/data-pipeline/AGENTS.md`, and `.scratch/README.md`.
- [x] Extend `packages/web/scripts/a11y.mjs` to check a Profile Page route in both EN and RU at 1440 / 768 / 390 viewports; fix any axe violations.
- [x] Capture and inspect Playwright screenshots on desktop and mobile in both EN and RU (including BCE and CE figures, hover-projected connections, and `#moment-` anchor arrival).
- [x] Full workspace checks pass: `npm run lint`, `npm run typecheck`, `npm run lint:boundaries`, `npm run test`, and `npm run build`.
