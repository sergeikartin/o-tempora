Type: task
Status: resolved

Add build-time structured years on `ProfileKeyMoment` and precomputed incoming `backlinks` on `Profile` so the Profile Page needs no client-side date regexes and no extra backlink requests.

Spec: [../spec.md](../spec.md)

## Acceptance Criteria

- [x] `packages/shared-types/src/index.ts` adds optional `startYear?: number` and `endYear?: number` to `ProfileKeyMoment`, and optional `backlinks?: readonly ProfileConnection[]` to `Profile`.
- [x] `data-pipeline` output parses `startYear` and `endYear` (astronomical years, ADR 0001) deterministically from the English source `keyMoments[i].date` against the subject’s lifespan and writes the same numbers onto both English and Russian shipped Profile JSONs.
- [x] `data-pipeline` output computes incoming `backlinks` per locale by inverting all resolved outgoing `connections` across approved Profiles (excluding self-links, deterministic order) and embeds them in each target `profiles/<locale>/<slug>.json`.
- [x] `data-pipeline` validates that no entity slug collides with reserved root paths (`timeline`, `assets`, `profiles`, `details`, `about`, `help`, `search`, `api`, `404`, or 2-letter locale codes).
- [x] Unit tests in `data-pipeline` cover BCE dates, CE dates, year spans, single dates, unparseable dates (omitted cleanly), mutual/incoming backlinks in both locales, and reserved-slug validation.
- [x] `npm run typecheck`, `npm run lint`, and `npm run test` pass in `shared-types` and `data-pipeline`.
