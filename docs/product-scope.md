# Product Scope

O Tempora helps visitors see whose lives overlapped and what else was happening. Its read-only timeline spans roughly 800 BCE to the present and can extend to 3000 BCE. People, Conflicts and Milestones share one time axis. The project draws on Map of Contemporaries and Wait But Why’s “Horizontal History.”

## Visitor flow

- The Landing Page offers seven switchable Curiosities with dated marks, one primary action to open each story at its lead entity’s Profile passage (`/<slug>/#...`), a header link to the full timeline (`/timeline/`), and source and data-license credits.
- The default timeline opens at 1740–1860 and Mainstream (which includes all profiled entities alongside Mainstream-scored entries; Legendary remains strictly fame-gated). Visitors pan or zoom, adjust Detail Level and combine Occupation, Region, and Conflicts & Milestones filters. Search honors those filters across all four Detail Levels; picking an unprofiled entity below the active Detail Level raises Detail Level to the minimum tier that includes it so closing the panel never hides its mark.
- Clicking any profiled entity (Person, Conflict, or Milestone) on the timeline, picking one in Search, or visiting `/timeline/?e=<profiled-slug>` opens its dedicated **Profile Page** (`/<slug>/` or `/ru/<slug>/`) with a contextual sticky timeline, Key Moments, Interesting Facts, contemporaries/Connections, and contemporary World Events. Profile Pages offer a `See era on Timeline` action above the Profile timeline (`/timeline/?from=<start>&to=<end>`) that centers the timeline on that interval at the default zoom without opening a drawer (clearing `?from=&to=` once the visitor pans or zooms). Unprofiled entities open the compact detail panel on `/timeline/?e=<slug>`. Entity Links center the entity at the default zoom. Back retraces navigation naturally.
- Help explains navigation, marks, colors and Detail Level. Visitors open it with the Top Bar or `?` and use it to reach About, which credits the data and code licenses. The language switch is in the Top Bar.
- English and Russian share the same entities. Phone layouts support both orientations down to roughly 360–390px. [Design](../packages/web/DESIGN.md) · [Routes](deployment.md)

## V1 boundaries

Out of scope are accounts, editing, live external data, a map view, pairwise connection lines, dimming or ranking unselected marks, guided tours, rich media, side-by-side bilingual presentation and additional locales. The timeline URL shares an unprofiled entity (`?e=<slug>`) or an era-jump arrival span (`?from=<start>&to=<end>`, cleared on pan/zoom). Viewport, Detail Level and filters stay local to the visit.
