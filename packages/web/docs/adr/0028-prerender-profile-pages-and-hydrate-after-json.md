---
status: accepted
date: 2026-12-27
---

# Prerender Profile Pages at build time and hydrate after loading core marks and profile JSON

## Context

[ADR 0025](0025-static-profile-shells-and-shared-timeline-primitives.md) emitted static HTML shells for curated Profile Pages (`/<slug>/` and `/ru/<slug>/`) with per-entity metadata, leaving `<div id="root"></div>` empty until JS booted, loaded `marks.core`, and fetched `/profiles/<locale>/<slug>.json`. Because curated Profile Pages represent >99% of indexable URLs (660 of 664 sitemap entries), shipping empty shells makes Profile prose and internal links invisible to non-JS crawlers, adds a rendering wave in Google Search, and delays first contentful paint. Meanwhile, `ProfilePage` and `ProfileTimeline` are already pure JSX with a deterministic fallback width (`FALLBACK_WIDTH_PX`) and no imperative D3 DOM.

## Decision

1. **Prerender Profile Pages in `vite-plugins/profile-shells.ts`:** During `closeBundle`, spin up one Vite SSR server per locale (sharing `vite-plugins/ssr-server.ts` with `prerender-default-viewport.ts`), load `marks.core` once per locale, and render `<ProfilePageApp>` synchronously with `renderToString` against each entity’s `profiles/<locale>/<slug>.json` into `dist/<slug>/index.html` and `dist/ru/<slug>/index.html`. Replace the template’s Latin-only font preloads with locale-matched Cyrillic + Latin preloads on `/ru/<slug>/index.html`.
2. **Hydrate after awaiting `marks.core` and `profile.json` (no inline JSON):** Keep `profiles/<locale>/<slug>.json` as external static JSON ([ADR 0024](0024-static-runtime-details-and-retry-fallback.md)). In `src/profile.tsx`, when `#root` already has prerendered children on a Profile route, await `Promise.all([loadCore(), loadProfile(locale, slug)])` and call `hydrateRoot` (falling back to `createRoot` only if the profile fetch fails). Defer reading `window.location.hash` (`#moment-<n>` / `#fact-<n>`) to `useEffect` in `ProfilePageApp` so fragment arrivals hydrate without mismatch.
3. **Keep `/entry/` and `/ru/entry/` as CSR shells:** Overview Pages are dynamic `?s=<slug>` routes marked `noindex` and do not need prerendering.

## Consequences

- Every curated Profile Page serves complete semantic HTML (`<h1>`, overview, Key Moments, Interesting Facts, SVG Profile Timeline, and internal links) before any JS executes, while keeping HTML files free of duplicated inline JSON payloads.
- Build time adds two SSR server startups plus 660 synchronous in-memory `renderToString` calls (~a few seconds total).
- `ProfilePageApp`, `ProfilePage`, and `ProfileTimeline` must keep their initial render deterministic against `marks.core` + `profile.json` (no `window`/`document` reads in render) so `hydrateRoot` remains mismatch-free.
