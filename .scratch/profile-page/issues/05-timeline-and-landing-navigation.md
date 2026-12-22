Type: task
Status: resolved
Blocked by: 03, 04

Wire navigation between the Timeline, Landing Page, Top Bar, and Profile Pages, and retire the throwaway dev prototype from `main`.

Spec: [../spec.md](../spec.md)

## Acceptance Criteria

- [x] Clicking a profiled Person (`entityType === 'person' && entity.hasProfile`) on `TimelineCanvas` or selecting one in Timeline Search navigates directly to `/<slug>/` (or `/ru/<slug>/`), replacing `DetailPanel` for profiled People.
- [x] Unprofiled People, Conflicts, and Milestones continue opening `DetailPanel` on `/timeline/?e=<slug>`.
- [x] Visiting `/timeline/?e=<slug>` directly (including via `"View on Timeline ↗"` from a Profile Page) does **not** redirect back to `/<slug>/`; it frames and highlights the Mark on the timeline and offers a clear action to open the Profile Page.
- [x] Landing Page Curiosities whose lead entity is a profiled Person link directly to `/<slug>/#moment-<n>` or `/<slug>/#fact-<n>` (EN and RU); Conflict/Milestone-led Curiosities keep linking to `/timeline/?e=<slug>#...`.
- [x] Top Bar on the Profile Page omits timeline-only controls (`Detail Level`, `Filters`), routes Search picks cleanly (profiled People → `/<slug>/` or `/ru/<slug>/`, others → `/timeline/?e=<slug>`), and pairs the language switch across `/<slug>/` ↔ `/ru/<slug>/` (falling back to `/<locale>/timeline/?e=<slug>` if the sibling Profile is absent).
- [x] Remove throwaway `widgets/person-page-prototype/`, `PrototypeSwitcher`, dev-only `?variant=` hooks in `App.tsx`, and the dev-only backlink middleware from `vite-plugins/profiles-static.ts` (prototype remains preserved on branch `prototype/person-page-snapshot`).
- [x] All `App.*.test.tsx`, `curiosities.test.ts`, and `TopBar.test.tsx` suites pass.
