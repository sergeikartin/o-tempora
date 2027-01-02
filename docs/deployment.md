# Deployment

One Vite build publishes the static landing pages, timeline pages, Overview Page shells, and per-entity Profile Page HTML shells to GitHub Pages at `otempora.info`. The URL determines the locale at runtime. [Locale and dataset loading](config-variables.md)

## Build

Run `npm run build` from the repo root. Vite writes the HTML entries, generated Profile Page shells, updated `sitemap.xml`, and shared JS/CSS assets to `packages/web/dist/`.

- `eager-detail-modulepreload.ts` preloads each timeline and profiles directory entry’s `marks.core` chunk for its locale. `landing-profile-prefetch.ts` writes a per-locale manifest for the Profile Page entry assets and eager `marks.core` dataset; hovering, focusing, or touching the landing CTA or a Featured Profile card prefetches those assets plus the target Profile Page HTML and JSON.
- `critical-font-preload.ts` preloads above-the-fold fonts per locale (`latin` on EN routes, `latin` + `cyrillic` on `/ru/` routes). The timeline uses Golos Text 400/600/700 and Literata 600; Profile Pages and Overview Pages add Literata 400; the landing and profiles directory use Golos Text 400/600 and Literata 600. The build sets `font-display: block` for Fontsource faces.
- `prerender-default-viewport.ts` renders landing, profiles directory, and timeline markup into `#root` for each locale. The timeline prerenders the default opening window (~1740–1860) and localized century overview heading, and its inline pre-hydration script aligns scroll offsets and the century heading to the real viewport width. React hydrates the static markup and D3 adopts existing marks using the shared `mark-renderer.ts` descriptors. [Prerender decision](../packages/web/docs/adr/0013-prerender-default-viewport-for-lcp.md)
- `critical-css.ts` runs after prerendering on landing, profiles directory, and timeline entries so Beasties sees the actual markup. It inlines critical CSS and font faces, defers the remaining shared stylesheets, force-includes the wrapper rules needed for first layout measurement, and on timeline entries inlines the timeline entry stylesheet (`assets/main-*.css`) in full so client-mounted controls (Minimap, Scrubber, era lens) render styled before deferred stylesheets load.
- `profile-shells.ts` validates that no profiled entity slug collides with reserved root paths (`isReservedRootSlug`, including `'entry'`) or 2-letter locale codes, prerenders each Profile Page (`<ProfilePageApp>` against `marks.core` + `profiles/<locale>/<slug>.json` via one shared Vite SSR server per locale) into `dist/<slug>/index.html` and `dist/ru/<slug>/index.html` with per-entity `<title>`, enriched `<meta name="description">`, `content-language`, canonical, paired `hreflang` tags, JSON-LD (`BreadcrumbList`, `Article`, and `Person`/`Event`/`Thing`), and locale-matched font preloads, removes the intermediate `dist/profile/` template directory, and generates `dist/sitemap.xml` with all Landing, Timeline, Profiles Directory, and Profile Page routes (excluding `/entry/` and `/ru/entry/`). At runtime, `src/profile.tsx` awaits `marks.core` and `profiles/<locale>/<slug>.json` in parallel and calls `hydrateRoot` so the static HTML stays visible immediately without a loading flash. [Profile shells decision](../packages/web/docs/adr/0025-static-profile-shells-and-shared-timeline-primitives.md) · [Profile prerender decision](../packages/web/docs/adr/0028-prerender-profile-pages-and-hydrate-after-json.md)

## Profiles and Details

Profile Pages fetch `/profiles/<locale>/<slug>.json` for curated entities, and Overview Pages (`/entry/?s=<slug>`) fetch `/details/<locale>/<0..f>.json` for unprofiled entities. The dev server serves the files directly from `packages/data-pipeline/dist/data/` (built automatically by `dev`/`build`). When Vite writes the production bundle, `vite-plugins/profiles-static.ts` copies `profiles/` and `details/` to `dist/`. GitHub Pages serves the files with `Cache-Control: max-age=600`, so a changed Profile can take up to ten minutes to reach a returning visitor.

## URL structure

English is served from the domain root; every other locale gets its own `/<locale>/` subpath — Russian at `/ru/` today, and the same pattern for any locale added later. There is no `/en/` path and no root redirect.

| URL | Entry | Indexed | Page |
|---|---|---|---|
| `/` | `index.html` | Yes | Landing, English |
| `/ru/` | `ru/index.html` | Yes | Landing, Russian |
| `/timeline/` | `timeline/index.html` | Yes | Global Timeline, English (optional `?e=<slug>` era lens) |
| `/ru/timeline/` | `ru/timeline/index.html` | Yes | Global Timeline, Russian (optional `?e=<slug>` era lens) |
| `/profiles/` | `profiles/index.html` (`src/profiles.tsx`) | Yes | Curated Profiles Directory, English |
| `/ru/profiles/` | `ru/profiles/index.html` (`src/profiles.tsx`) | Yes | Curated Profiles Directory, Russian |
| `/<slug>/` | `dist/<slug>/index.html` (`src/profile.tsx`) | Yes | Curated Profile Page, English |
| `/ru/<slug>/` | `dist/ru/<slug>/index.html` (`src/profile.tsx`) | Yes | Curated Profile Page, Russian |
| `/entry/?s=<slug>` | `entry/index.html` (`src/profile.tsx`) | `noindex` | Auto-generated Overview Page, English |
| `/ru/entry/?s=<slug>` | `ru/entry/index.html` (`src/profile.tsx`) | `noindex` | Auto-generated Overview Page, Russian |

Canonical routes carry paired `hreflang` links (`x-default` points to the English route in each pair: `/`, `/timeline/`, `/profiles/`, or `/<slug>/`). `dist/sitemap.xml` includes Landing, Timeline, Profiles Directory, and curated Profile Pages, and excludes `/entry/` and `/ru/entry/`.

Language switching rules:
- Landing Page: preserves the chosen Curiosity `#<id>` hash (`/` ↔ `/ru/`).
- Global Timeline: preserves `?e=<slug>` when an era highlight is active (`/timeline/` ↔ `/ru/timeline/`).
- Profile Page: switches to the sibling locale’s `/<slug>/` (or `/ru/<slug>/`) when a curated Profile exists there, or falls back to that locale’s Overview Page (`/ru/entry/?s=<slug>` or `/entry/?s=<slug>`).
- Overview Page: switches to the sibling locale’s `/ru/entry/?s=<slug>` (or `/entry/?s=<slug>`), which automatically redirects via `location.replace` to the curated Profile Page if one exists in that locale.

## 404 page

Both Pages and Vite preview serve `dist/404.html` for unresolved paths. The source in `packages/web/public/404.html` is a self-contained, bilingual, `noindex` page with root-relative links to both timelines. `appType: 'mpa'` preserves real 404 responses.

## CI

`.github/workflows/ci.yml` checks pushes to `dev` and PRs into `main` or `dev`. It lints all packages, typechecks and tests the pipeline and web, and checks web boundaries and production build. The `main` branch requires the checks.

## Deploying

`dev` is the working branch; PRs merge into `main`, and `.github/workflows/deploy.yml` builds and deploys to GitHub Pages automatically on every push to `main` (or via manual `workflow_dispatch`). It writes a `CNAME` file (`otempora.info`) into `packages/web/dist/` so the custom domain survives each deploy, then publishes that directory through `actions/upload-pages-artifact` + `actions/deploy-pages`. GitHub Pages is configured to deploy from GitHub Actions with custom domain `otempora.info` and HTTPS enforced.

## Verifying locally

After building, run `npm run preview --workspace packages/web -- --port 4173` in a terminal. Use another terminal to check the routes with the local proxy bypassed.

```sh
for path in / /ru/ /timeline/ /ru/timeline/ /entry/ /ru/entry/ /leonardo-da-vinci/ /ru/leonardo-da-vinci/ /anything-else; do
  curl --noproxy '*' -s -o /dev/null -w "$path %{http_code}\n" "http://127.0.0.1:4173$path"
done
```

Expect eight `200` responses followed by `404`. Stop preview with Ctrl+C in its terminal.
