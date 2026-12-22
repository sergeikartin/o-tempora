---
status: accepted
date: 2026-12-22
---

# Build-time per-profile HTML shells on Vite MPA and shared timeline primitives

## Context

GitHub Pages serves static files and returns `404.html` for unknown paths; we want real `200` responses, per-page `<title>`, `<meta name="description">`, `<link rel="canonical">`, and paired `hreflang` tags for every profiled Person (`/<slug>/` and `/ru/<slug>/`) without introducing a runtime server or migrating away from Vite MPA in V1. At the same time, the Profile Page’s lifespan-fitted `ProfileTimeline` must match `TimelineCanvas`’s `YearAxis`, 25-year zebra/century-seam layer, and SVG Mark geometry without duplicating code or breaking Steiger FSD boundaries.

## Decision

1. Add `profile/index.html` + `src/profile.tsx` as a Vite MPA entry sharing JS/CSS chunks with the landing and timeline bundles.
2. Add `vite-plugins/profile-shells.ts`:
   - In dev (`serve`), rewrites `/<slug>` and `/ru/<slug>` to `/profile/index.html` only when `<slug>` is not a reserved root path and corresponds to a shipped Person Profile JSON, injecting the same `<link rel="alternate" hreflang="...">` tags so sibling-locale detection works identically in dev and prod.
   - In production (`build`), verifies no profiled Person slug collides with `RESERVED_ROOT_SLUGS` or `profile`, emits `dist/<slug>/index.html` and `dist/ru/<slug>/index.html` from the compiled template with per-person metadata and paired `hreflang` tags, removes the intermediate `dist/profile/` directory, and writes `dist/sitemap.xml` covering base routes and all Profile Pages.
3. Extract `YearAxis` (generalized to compute BCE/CE CSS-gradient tick phase offsets from `xScale.domain()[0]` and `Math.max(domainStart, 0)`), `ZebraLayer`, `RichText`, and shared mark geometry constants into `src/shared/` (`shared/ui/` and `shared/config/timeline-geometry.ts`) so both `widgets/timeline-canvas` and `widgets/profile-page` consume one implementation.

## Consequences

- GitHub Pages and `vite preview` serve real `200`s for profiled People and real `404`s for unknown or unprofiled paths while keeping URLs and static JSON contracts clean for any future SSR/SSG migration.
- `TimelineCanvas` and `ProfileTimeline` cannot visually drift on Year Axis ticks, century seams, or mark proportions, and Steiger FSD boundary checks stay green.
