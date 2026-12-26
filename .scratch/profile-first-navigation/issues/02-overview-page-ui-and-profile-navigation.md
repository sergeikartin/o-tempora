Type: task
Status: ready-for-agent
Blocked by: 01

Build the auto-generated Overview Page view on `/entry/?s=<slug>` (reusing `widgets/profile-page`), retire inline peeks and the Help button on Profile/Overview Pages, add the compact attribution footer, and update `See era on Timeline` links to `/timeline/?e=<slug>`.

Spec: [../spec.md](../spec.md)
ADR: [../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md](../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md)

## Acceptance Criteria

- [ ] **Overview Page (`/entry/?s=<slug>`, `/ru/entry/?s=<slug>`)**:
  - Resolves `<slug>` from `marks.core` + `marks.extended` (requesting `marks.extended` eagerly) and loads Wikipedia `description`, `wikipediaUrl`, `image`, and `imageAttribution` from `details/<locale>/<bucket>.json` with retry fallback on error.
  - Renders the shared `ProfilePage` layout family: Masthead (name, dates, age for People, Tagline, portrait when present, lane/occupation/region tags), sticky `ProfileTimeline` (empty `moments`, showing subject bar on row 0 above `YearAxis`, contemporary `World Events` below, and `See era on Timeline`), Wikipedia lead summary + `"Read on Wikipedia ↗"` link (**no extra "Overview · from Wikipedia" label**), and full Contemporaries (Generational Arc / People Alive Then) + World Events sections.
  - Updates `document.title` to `<Entity Name> — O Tempora` on load; handles missing/unknown `?s=` gracefully with Search and links back to Landing and Timeline.
- [ ] **Profile Page & Overview Page Top Bar**:
  - Keeps only `Logo` (→ Landing), `Search`, and `Language` (remove the `Help` trigger and `?` Help shortcut from Profile and Overview Pages; keep no top-bar `Timeline` link).
- [ ] **Compact attribution footer**:
  - Add a shared attribution footer matching the Landing Page footer (data sources, CC BY-SA 4.0 license link, Made by / GitHub source link) to the bottom of both Curated Profile Pages and Overview Pages.
- [ ] **Retire inline peeks on Profile Pages**:
  - Remove inline peek expansion state and styles from `widgets/profile-page`.
  - Unprofiled peers, World Events, and Connections navigate directly to `/entry/?s=<slug>` (or `/ru/entry/?s=<slug>`), while keeping a subtle visual badge/weight distinguishing curated Profiles from Overview entries.
- [ ] **Era-jump links**:
  - Update `See era on Timeline` on both Profile Pages and Overview Pages to link to `/timeline/?e=<slug>` (or `/ru/timeline/?e=<slug>`), replacing `?from=&to=`.
- [ ] Unit tests cover Overview Page rendering (Person, Conflict, Milestone), detail-bucket retry fallback, missing-slug state, Profile Page direct links to `/entry/?s=<slug>`, Top Bar without Help, and footer rendering in EN & RU.
