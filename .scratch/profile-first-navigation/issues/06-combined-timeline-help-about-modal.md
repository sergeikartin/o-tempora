Type: task
Status: ready-for-agent
Blocked by: 04

Replace the two-step Help → About modal flow on the Global Timeline with a single combined **Help & About** modal that presents About & data/code license attribution by default alongside updated Timeline reading and navigation notes.

Spec: [../spec.md](../spec.md)
ADR: [../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md](../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md)

## Acceptance Criteria

- [ ] Merge `widgets/help-panel` and `widgets/about-panel` into one combined **Help & About** modal on `/timeline/` and `/ru/timeline/` (retiring the separate `AboutPanel` trigger/sub-modal and any unused `about-panel` code).
- [ ] Include **Timeline help notes** accurate to the redesigned timeline:
  - Explaining the three lanes (People, Conflicts, Milestones), mark shapes (bars vs dots, approximate fades) and colors, horizontal panning (drag, scroll, arrow keys, Minimap/Scrubber), Filters, global Search, and clicking marks to open Profiles.
  - Removing all outdated instructions for Zoom (`+/-`, pinch, Ctrl+wheel), Detail Level tiers, and the retired sidebar detail panel.
- [ ] Include **About & attribution** directly inside the same modal (project summary, Pantheon 2.0 / Wikidata / Wikipedia CC BY-SA 4.0 data attribution, GitHub source link, and locale switch link if retained).
- [ ] Keep the Top Bar trigger, `?` keyboard shortcut, Escape close, focus trap, and accessible dialog semantics (`aria-labelledby`, touch-friendly close button) working across desktop and phone viewports in both EN & RU.
- [ ] Update Help/About unit tests and verify Russian copy fits cleanly at 360–390px without overflow.
