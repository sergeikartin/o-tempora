Type: task
Status: ready-for-agent

Add the static `/entry/` and `/ru/entry/` HTML shells, reserve `'entry'` in `RESERVED_ROOT_SLUGS`, and add Overview Page route helpers and locale-switching support so unprofiled entities have a dedicated `noindex` route without generating thousands of static HTML files.

Spec: [../spec.md](../spec.md)
ADR: [../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md](../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md)

## Acceptance Criteria

- [ ] Add `'entry'` to `RESERVED_ROOT_SLUGS` in `packages/shared-types/src/index.ts` and cover it in shared-types / `profile-shells.test.ts` tests.
- [ ] Add `entryPageHref(slug, locale?)` (emitting `/entry/?s=<slug>` or `/ru/entry/?s=<slug>`) and `entityPageHref(entity, locale?)` (routing `hasProfile` → `/<slug>/`, otherwise → `/entry/?s=<slug>`) in `packages/web/src/shared/config/routes.ts`.
- [ ] Add `packages/web/entry/index.html` and `packages/web/ru/entry/index.html` with `<meta name="robots" content="noindex">` and wire them into `packages/web/vite.config.ts` (`rollupOptions.input`), sharing JS/CSS chunks with the Profile Page entry (`src/entry.tsx` or `src/profile.tsx`).
- [ ] When `/entry/?s=<slug>` (or `/ru/entry/?s=<slug>`) resolves an entity with `hasProfile: true` in the active locale, redirect cleanly via `window.location.replace` to `/<slug>/` (or `/ru/<slug>/`).
- [ ] Update `packages/web/src/shared/config/switch-language.ts` so language switching on Profile and Overview Pages navigates to `/<slug>/` / `/ru/<slug>/` when profiled in the target locale, or `/entry/?s=<slug>` / `/ru/entry/?s=<slug>` otherwise.
- [ ] Verify existing Vite plugins (`critical-css`, `critical-font-preload`, `prerender-default-viewport`, `eager-detail-modulepreload`, `profile-shells`, `profiles-static`) build cleanly and exclude `/entry/` and `/ru/entry/` from `dist/sitemap.xml`.
- [ ] `npm run build` succeeds and local `vite preview` returns `200` for `/entry/` and `/ru/entry/` alongside existing routes and `404` for unknown paths.
