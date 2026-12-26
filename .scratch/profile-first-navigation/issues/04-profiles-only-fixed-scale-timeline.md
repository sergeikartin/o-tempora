Type: task
Status: ready-for-agent
Blocked by: 03

Simplify `/timeline/` and `/ru/timeline/` into a Profiles-only, fixed-scale panoramic timeline: remove zoom, remove the Detail Level switch, retire the `DetailPanel` sidebar drawer, and replace exact Focus Range years with a localized century overview heading.

Spec: [../spec.md](../spec.md)
ADR: [../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md](../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md)

## Acceptance Criteria

- [ ] **Profiles-only default dataset**:
  - The Global Timeline renders only curated Profiles (`hasProfile === true`, today's 330 Mainstream baseline, growing automatically as Profiles are added), filtered by active `Occupation`, `Region`, and `Conflicts & Milestones` filters (while keeping a hook/prop for ticket 05 to pin a single `?e=<slug>` entity).
  - Remove the Detail Level switch from `TopBar` and retire unused Detail Level UI/state (`features/filter-by-fame-score` / `DetailLevelSwitch` if no longer referenced elsewhere).
- [ ] **Remove zoom completely**:
  - Lock horizontal scale to the fixed ~1-century desktop scale (~100–120 years visible at desktop width, opening around 1740–1860).
  - Remove zoom buttons, Ctrl/Cmd+wheel zoom, pinch-to-zoom, `+`/`=`/`-` keyboard zoom shortcuts, and animated zoom transition scaffolding (`ScrubberHandle` animated zoom hooks, deferred zoom commit timer).
  - Preserve smooth panning (native horizontal scroll, mouse drag with inertia, Shift+wheel, arrow keys, desktop Minimap, phone Scrubber).
- [ ] **Century overview heading**:
  - Replace exact year formatting in `FocusRange` with a localized century / century-span formatter driven by the visible viewport (e.g. `18th century`, `18th – 19th century`, `5th century BCE`, `1st century BCE – 1st century CE` in EN, and natural Russian equivalents such as `XVIII век`, `XVIII – XIX века`, `V век до н. э.`).
  - Update `packages/web/vite-plugins/prerender-default-viewport.ts` (and its inline hydration script) so build-time prerendering and first paint match the century overview heading with zero hydration mismatches.
- [ ] **Retire the sidebar drawer (`DetailPanel`)**:
  - Remove `widgets/detail-panel` and Selection drawer state (`features/select-timeline-entity` drawer plumbing) from `App.tsx` and `TimelineCanvas.tsx`.
  - Clicking any profiled mark on the timeline navigates directly to `/<slug>/` (or `/ru/<slug>/`).
- [ ] Update affected unit tests (`App.test.tsx`, `TimelineCanvas` tests, `FocusRange` tests, `prerender-default-viewport` tests) and verify `npm run lint`, `npm run typecheck`, `npm run lint:boundaries`, and `npm run test` pass.
