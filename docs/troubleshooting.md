# Troubleshooting

## Conflict starts in the wrong year

Check `period.start.year` in the published Events dataset against the Description and end date. Wikidata’s P585 (point in time) can describe the end or an entire century. For example, it places the American Civil War in 1865 while P580 gives its 1861 start.

In `packages/data-pipeline/src/fetch/queries/curated-enrichment.ts`, keep P580 before P585 in `CONFLICT_DATE_PROPERTIES` (used whenever `categoryGroup === 'conflicts'`, driving both the date and precision `COALESCE`). From the repo root, refresh the Events lane, then rebuild the data.

```sh
npm run fetch --workspace packages/data-pipeline -- --lane=events
npm run build-data --workspace packages/data-pipeline
```

To refresh only enrichment, run `NODE_USE_ENV_PROXY=1 node src/fetch/fetch-curated-enrichment.ts --lane=events` from `packages/data-pipeline` before building. Spot-check dates for newly curated conflicts.

## Hydration mismatch in dev

Prerendering runs on build, so the dev HTML has an empty `#root`. Hydrating that container triggers a mismatch at the app heading. In `packages/web/src/main.tsx` and `landing.tsx`, use `hydrateRoot()` when `rootElement.hasChildNodes()` and `createRoot().render()` otherwise.

For a blank built page, check the Network panel for a stalled Umami script. Keep it `async`. A `defer` analytics script shares the module entry’s ordered execution queue and can block hydration.
