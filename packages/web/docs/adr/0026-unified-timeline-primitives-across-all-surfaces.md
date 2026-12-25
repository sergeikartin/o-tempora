---
status: accepted
date: 2026-12-25
---

# Unify timeline primitives across Main, Profile, and Landing surfaces

## Context

[ADR 0025](0025-static-profile-shells-and-shared-timeline-primitives.md) shared `YearAxis`, `ZebraLayer`, and basic mark-height constants between `TimelineCanvas` and `ProfileTimeline`, but the Landing Page’s `CuriosityFigure` still used a separate HTML/CSS chart (ledger-paper surface, manual `curiosity.ticks` guides, `8px` opaque bars, and `14px` left-aligned labels above every track). Meanwhile, `ProfileTimeline` had drifted from `TimelineCanvas` on lane-caption font size (`9px` vs `11px`), row spacing (`7px`/`10px` vs `8px`/`12px`), Key Moment dot radius (`4px` vs `5px`), hover label scale (`1.12` vs `1.15`), hover halos, and a missing vertical bottom scroll fade.

## Decision

1. **D3-free shared scale and primitives in `src/shared/`**:
   - Define `TimelineLinearScale` and `createLinearScale` in `shared/config/timeline-geometry.ts` so `YearAxis` and `ZebraLayer` require zero runtime D3 dependency and work cleanly on the SSR-prerendered Landing Page.
   - Centralize shared row-spacing constants (`ROW_GAP`, `LANE_PADDING_Y`, `LABEL_TEXT_HEIGHT_PX`, `PERSON_LABEL_GAP`, `MILESTONES_MARKER_LABEL_GAP`, `PERSON_ROW_PITCH`, `HOVER_LABEL_SCALE`), extract `placeHorizontalMark` / `packIntervalIntoRows` into `shared/lib/timeline/`, and extract `LaneCaption` (`18px` gutter, `11px` rotated uppercase caption) and `ApproxDots` into `shared/ui/`.
2. **Adaptive `YearAxis` cadence and card edge clamping**:
   - Step `YearAxis` labels through `10 → 20 → 50 → 100` years using `MIN_DECADE_LABEL_SPACING_PX` (`40px`) so wide fixed-width windows (such as 115–140 year Curiosities or mobile lifespans) keep intermediate year anchors alongside century pill badges.
   - Support optional `edgeInsets` on `YearAxis` (used by Profile and Landing cards) to clamp near-edge labels inward instead of slicing them at `overflow: hidden`, resolving collisions with `century > unclamped > clamped` priority.
3. **Rebuild `CuriosityFigure` on the shared parchment ledger**:
   - Render Landing Curiosities as edge-to-edge parchment cutouts (`--color-bg-base`) using `ZebraLayer`, `YearAxis`, `LaneCaption` (`People` / `Events` in EN; `Люди` / `События` in RU), `40px` horizontal overflow fades, and `6px`/`r=5px` SVG marks at `--mark-opacity-resting` (`0.8`) with mark-anchored `11px` Ink labels + muted inline years (wrapping onto 2 lines on narrow viewports). Remove manual `curiosity.ticks` and render a `12px` parchment+zebra floor below `YearAxis` on People-only curiosities.
4. **Close `ProfileTimeline` drift**:
   - Adopt `LaneCaption`, `ApproxDots`, shared layout constants, `POINT_RADIUS` (`5px`) for Key Moment dots, `1.15` hover label scale, and a `40px` `data-has-more-below` bottom fade on `.bottomLane`.
   - Split direct timeline mark hover (Main Timeline’s no-halo hover: weight/radius + opacity + label scale + Profile tooltip) from card/row cross-highlight and pinned/anchored selection (which surfaces the selection halo).

## Consequences

- All three timeline surfaces read as windows onto the same parchment ledger and share one source of truth for axis ticks, zebra seams, lane captions, and mark geometry while keeping `ProfileTimeline` and `CuriosityFigure` as thin declarative renderers and keeping `LandingPage` free of D3.
- Steiger mini-FSD boundaries remain intact (`shared` → `widgets` / `app`).
