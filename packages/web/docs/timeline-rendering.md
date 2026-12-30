# Timeline rendering

## Canvas and rows

- Keep layout, fixed scale, item mapping and D3 rendering in `widgets/timeline-canvas/`. The lanes share one native horizontal scroll position at the fixed **Reference Scale** (`1000 / 120 ≈ 8.333 px/year`, roughly one century per desktop viewport; no zoom). Each visual lane owns its vertical overflow.
- The Global Timeline displays L1+L2 (Legendary + Mainstream) curated **Profiles** (`isGlobalTimelineEligible`), narrowed by active Occupation, Region, and Conflicts & Milestones filters, plus at most one pinned entity from `/timeline/?e=<slug>` (which stays visible even if Specialized/Deep Cut, unprofiled, or excluded by active filters). Marks whose span ends before `PAN_MIN_YEAR` are omitted from the Global Timeline and Minimap so off-canvas labels cannot bleed past the left edge or skew bucket 0.
- Use astronomical years for positions (year 0 is 1 BCE) and the shared BCE/CE formatter for display. Approximate mark endpoints extend outward with 3 tapering, fading dots along the time axis (and symmetrically on both sides of approximate point dots).
- The pipeline greedily packs rows against the full dataset at the Reference Scale. It accounts for label widths in pixels. The web app keeps the assigned row identity and compacts visible rows. [Row assignment](../../../docs/adr/0005-row-assignment-moves-to-the-pipeline.md)
- Use literal marker classes for D3 joins and scope selectors to the owning lane’s SVG. CSS Module classes are styling hooks. Clicking any mark resolves the entity from the loaded dataset and navigates directly to its **Profile Page** (`/<slug>/`) or **Overview Page** (`/entry/?s=<slug>`).
- Period labels pin to the viewport’s left edge until their mark ends, stopping before the next mark in the row. Point labels sit by their dots. `usePinnedLabels` updates changed positions using the browser’s applied scroll offset.
- Lane edge fades use scroll and resize attributes for horizontal overflow and for rows above People or below Conflicts & Milestones. Keep the left caption strip solid.

## Axis, heading and navigation

- The Year Axis and `ZebraLayer` share an adaptive grid cadence driven by `pixelsPerYear` (`10/25/100 → 50/100/500 → 100/250/1000 → 500/1000/5000 → 1000/2500/10000` years for minor ticks, zebra bands, and major seams/badges) while Year Axis labels step through `10 → 20 → 50 → 100 → 200 → 500 → 1000 → 2000 → 5000 → 10000` years, keeping ticks, labels, and striping legible across both the pannable timeline and multi-century/multi-millennium fixed-width cutouts (Profile/Overview Pages and Landing Page). Fixed-width cutouts pass `edgeInsets` to clamp near-edge labels inward while preferring major badges over colliding neighbors. The major badge, bold tick, lane seam and Minimap ticks share `--color-border-emphasis`. [Year Axis](adr/0012-year-axis-as-plain-css-ruler.md) · [Unified timeline primitives](adr/0026-unified-timeline-primitives-across-all-surfaces.md)
- The **Focus Range** above the lanes shows the localized century or century-span overview sampled from the central band of the visible viewport (middle third, capped at ±25 years — `18th century`, `18th – 19th century`, `5th century BCE`, and Russian Roman-numeral equivalents), kept in sync with `vite-plugins/prerender-default-viewport.ts`.
- Phones get a 24px **Scrubber** under the header strip in place of the desktop **Minimap**. Both use `centuryStripTicks`. A track tap eases to a year and dragging pans directly, clamped by the canvas. Reserve the slot on first paint. The thumb is at least 16px wide and its hit area extends upwards to 44px.

## Input

- A plain wheel scrolls lane rows vertically and Shift+wheel pans horizontally. Horizontal wheel/trackpad and touch swipes use native scrolling. Mouse drag coasts to the pan bounds unless reduced motion is enabled.
- Arrow keys pan a tenth of the viewport (half as far with Shift). The document handler skips text fields, selects, fieldsets, and open modals. Each lane is focusable for keyboard row scrolling.

## Era-highlighting lens (`?e=<slug>`)

- `App`’s era lens resolves `/timeline/?e=<slug>` against `marks.core` + `marks.extended`, requesting `marks.extended` on demand if `<slug>` is not yet in `marks.core` and silently stripping `?e=` via `replaceState` if unknown.
- Arriving with a valid `?e=<slug>` centers horizontally on the subject’s midpoint at the fixed scale (and centers vertically inside `PeopleLane` when the subject is a Person), highlights the subject’s mark, and renders an era overlay spanning all lanes:
  - Period entities (People, Conflicts, period Milestones): a shaded vertical time band bounded by two dashed vertical lines (consistent with `ProfileTimeline`).
  - Single-year Milestones: one crisp vertical marker line at that year.
- A compact dismissible banner sits alongside the Focus Range showing `"Viewing <Name>’s era"` (or event name & year), a link back to `/<slug>/` or `/entry/?s=<slug>`, and a `Clear` button. The highlight persists across panning and active Filters until dismissed, which removes the band, banner, and any temporary pinned mark and strips `?e=` via `replaceState`.
- People normally scrolls to its Year Axis edge when the visible rows change; while a Person era highlight is active, it stays centered on that mark as lane height settles.
