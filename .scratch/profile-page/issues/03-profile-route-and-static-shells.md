Type: task
Status: resolved

Add the dedicated root-level `/<slug>/` and `/ru/<slug>/` entry point and build-time static HTML shell generation so GitHub Pages and `vite preview` serve real `200` responses for profiled People and real `404` responses for unknown or unprofiled paths.

Spec: [../spec.md](../spec.md)

## Acceptance Criteria

- [x] Add `packages/web/src/profile.tsx` entry point and `profile/index.html` / `ru/profile/index.html` (or single template) sharing JS/CSS chunks with the existing Vite MPA build.
- [x] Add a Vite plugin that:
  - In dev (`serve`), rewrites `/<slug>` (and `/<slug>/`) and `/ru/<slug>` (and `/ru/<slug>/`) to the `profile` HTML template **only** when `<slug>` is not a reserved root path (`timeline`, `assets`, `profiles`, `details`, `src`, `@vite`, etc.) and `profiles/<locale>/<slug>.json` exists.
  - In production (`build`), fails fast if any profiled Person slug collides with a reserved root path or 2-letter locale code, and emits `dist/<slug>/index.html` and `dist/ru/<slug>/index.html` for every profiled Person in each locale, populating `<title>`, `<meta name="description">`, `<link rel="canonical">`, and paired `hreflang` tags (with `x-default` → `/<slug>/`).
- [x] Verify existing Vite plugins (`critical-css`, `critical-font-preload`, `prerender-default-viewport`, `eager-detail-modulepreload`) handle the new entry cleanly without breaking landing or timeline builds.
- [x] Update `sitemap.xml` generation/output to include the Profile Page URLs (or document if generated at build time).
- [x] `npm run build` succeeds and local `vite preview` verification returns `200` for `/leonardo-da-vinci/`, `200` for `/ru/leonardo-da-vinci/`, `200` for `/`, `/ru/`, `/timeline/`, `/ru/timeline/`, and `404` for `/does-not-exist/`.
