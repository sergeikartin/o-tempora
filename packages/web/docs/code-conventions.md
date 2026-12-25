# packages/web — Conventions

<!-- Frontend code patterns. Read before implementing features. -->

## React (mini-FSD)

- FSD layer and public-API boundaries are enforced by Steiger in pre-commit and CI — violations fail the build.
- Layers: `shared → features → widgets → app` (`entities`/`pages` omitted; entry points live under `app/`). Import only from lower layers.
- Expose one public `index.ts` per slice and import slices only through it.
- Keep D3 DOM manipulation client-only (build-time prerender plugins run without a D3 DOM).

## Styling

- Use CSS Modules co-located with each component; `src/app/global.css` is the sole global stylesheet.
- Consume colors, typography, motion, and radii via CSS custom properties from `src/app/global.css` ([Design tokens](design-tokens.md)) rather than hardcoded values.
- Share each lane's palette (Occupation Domain, Milestone Category Group, Conflict Color) across its marks and matching filter pills from a single source of truth.
- Query elements in JS and tests by role, text, or a dedicated `data-*` attribute (and use literal marker classes for D3 joins), treating CSS Module classes as styling-only.

## Timeline Rendering (D3)

Read [Timeline rendering](timeline-rendering.md) before changing D3 joins, scrolling, zoom, or Selection navigation.

## Data and Storage

- Feature slices own filter, Selection, and viewport state. Lift shared state to `app/` and pass it down as props; keep filters and viewport state in memory.
- Fetch `profiles/<locale>/<slug>.json` when `hasProfile` is set, and the Detail bucket `details/<locale>/<0..f>.json` otherwise, through `shared/api`'s `EntityContentStore` (shared by the detail panel and Profile Pages). On fetch failure, render the fallback and a retry action without caching the failure ([ADR 0024](adr/0024-static-runtime-details-and-retry-fallback.md)).
