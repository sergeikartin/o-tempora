Type: task
Status: resolved

Extract shared timeline visual primitives out of `widgets/timeline-canvas` (and `RichText` out of `widgets/detail-panel`) into `packages/web/src/shared/` so `TimelineCanvas` and the upcoming `ProfilePage` widget share the exact same `YearAxis`, zebra/century-seam styling, mark geometry constants, and bold-run text renderer without FSD violations.

Spec: [../spec.md](../spec.md)

## Acceptance Criteria

- [x] `YearAxis` (and its CSS module) lives in `shared/ui/` and computes BCE/CE CSS-gradient tick phase offsets from `xScale.domain()[0]` so it renders accurately both on the full-history `[MIN_YEAR, today]` scale and on any lifespan-fitted `[domainStart, domainEnd]` domain (BCE, CE, and crossing year 0).
- [x] Shared 25-year zebra + 1px century-seam helper/styles and mark sizing constants (`PERIOD_LINE_HEIGHT`, `SELECTED_LINE_HEIGHT_PX`, `SELECTED_POINT_RADIUS_PX`, `SELECTION_HALO_PX`, `LANE_CAPTION_GUTTER_PX`, etc.) are shared cleanly by both `TimelineCanvas` and `ProfilePage`.
- [x] Safe `**bold**` `RichText` renderer is extracted to `shared/ui/` and consumed by `DetailPanel`/`ProfileView` (ready for `ProfilePage`).
- [x] Existing `YearAxis.test.tsx`, `TimelineCanvas*.test.tsx`, `DetailPanel.test.tsx`, `npm run typecheck`, `npm run lint`, and `npm run lint:boundaries` (Steiger) all pass with zero visual regressions.
