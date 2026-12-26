Type: task
Status: ready-for-agent
Blocked by: 05, 06, 07

Update all living documentation and ADR statuses to match the delivered navigation, Overview Pages, and fixed-scale era-lens Timeline, and run the full build, route, accessibility, and visual verification sweep.

Spec: [../spec.md](../spec.md)
ADR: [../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md](../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md)

## Acceptance Criteria

- [ ] **ADRs**:
  - Flip `docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md` from `status: proposed` to `status: accepted`.
  - Mark superseded ADRs with `status: superseded` and `superseded-by` (preserving their original text): `docs/adr/0014-profile-first-era-jumps-and-mainstream-profile-inclusion.md` and `packages/web/docs/adr/0027-unprofiled-entity-opens-raise-detail-level.md` (plus any retired `DetailPanel`/zoom web ADRs if fully replaced).
- [ ] **Living docs updated in the same change**:
  - `docs/product-scope.md`
  - `GLOSSARY.md` (add Overview Page, update Focus Range / Detail Level / Entity Link / Search / Help / Landing Page / Top Bar definitions as needed)
  - `docs/config-variables.md`
  - `docs/deployment.md` (add `/entry/` and `/ru/entry/` routes, `noindex` note, updated language switch rules)
  - `packages/web/PRODUCT.md`, `packages/web/DESIGN.md`, `packages/web/docs/timeline-rendering.md`, `packages/web/AGENTS.md`
  - Update `.scratch/README.md` to record completion of `profile-first-navigation`.
- [ ] **Automated checks**:
  - `npm run lint` passes across all workspaces.
  - `npm run typecheck` passes across all workspaces.
  - `npm run lint:boundaries` passes.
  - `npm run test` passes across `shared-types`, `data-pipeline`, and `web`.
  - `npm run build` succeeds.
- [ ] **Route & preview verification**:
  - Local `vite preview` returns `200` for `/`, `/ru/`, `/timeline/`, `/ru/timeline/`, `/entry/`, `/ru/entry/`, `/leonardo-da-vinci/`, `/ru/leonardo-da-vinci/`, and `404` for `/does-not-exist/`.
  - `dist/sitemap.xml` includes `/`, `/ru/`, `/timeline/`, `/ru/timeline/`, and curated Profile Pages, and excludes `/entry/` and `/ru/entry/`.
- [ ] **Accessibility & visual sweep**:
  - `npm run a11y` passes with zero serious or moderate axe violations across desktop (1440×900), tablet (768×1024), and phone (390×844) in both EN & RU, covering Landing, Global Timeline (default + `?e=<slug>` + Help & About modal), Profile Page, and Overview Page (`/entry/?s=<slug>`). Update `packages/web/scripts/a11y-baseline.json` if routes/states changed.
  - Capture and inspect visual screenshots (`npm run shot`) at desktop and phone widths in EN & RU for Landing, Global Timeline (default & `?e=<slug>`), Profile Page, and Overview Page.
