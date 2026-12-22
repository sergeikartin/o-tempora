Type: task
Status: open

Add build-time structured years on `ProfileKeyMoment` and precomputed incoming `backlinks` on `Profile` so the Profile Page needs no client-side date regexes and no extra backlink requests.

Spec: [../spec.md](../spec.md)

## Acceptance Criteria

- [ ] `packages/shared-types/src/index.ts` adds optional `startYear?: number` and `endYear?: number` to `ProfileKeyMoment`, and optional `backlinks?: readonly ProfileConnection[]` to `Profile`.
- [ ] `data-pipeline` output parses `startYear` and `endYear` (astronomical years, ADR 0001) deterministically from the English source `keyMoments[i].date` against the subject’s lifespan and writes the same numbers onto both English and Russian shipped Profile JSONs.
- [ ] `data-pipeline` output computes incoming `backlinks` per locale by inverting all resolved outgoing `connections` across approved Profiles (excluding self-links, deterministic order) and embeds them in each target `profiles/<locale>/<slug>.json`.
- [ ] `data-pipeline` validates that no entity slug collides with reserved root paths (`timeline`, `assets`, `profiles`, `details`, `about`, `help`, `search`, `api`, `404`, or 2-letter locale codes).
- [ ] Unit tests in `data-pipeline` cover BCE dates, CE dates, year spans, single dates, unparseable dates (omitted cleanly), mutual/incoming backlinks in both locales, and reserved-slug validation.
- [ ] `npm run typecheck`, `npm run lint`, and `npm run test` pass in `shared-types` and `data-pipeline`.
