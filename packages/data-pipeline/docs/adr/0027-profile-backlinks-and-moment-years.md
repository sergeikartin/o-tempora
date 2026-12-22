---
status: accepted
date: 2026-12-22
---

# Precomputed incoming backlinks and structured Key Moment years in Profile JSONs

## Context

The Profile Page plots each subject’s **Key Moments** on a lifespan-fitted timeline and pins incoming **Connections** (backlinks from other Profiles) alongside outgoing Connections in the 5-band Generational Arc. Parsing localized free-text date strings (`"1687 год"`, `"c. 1494–1498"`, `"15 March 44 BC"`) on the client is brittle across locales, and discovering incoming backlinks at runtime would require fetching all ~245 Profile JSONs or maintaining a separate runtime index.

## Decision

1. Add optional `startYear?: number` and `endYear?: number` (astronomical years per `docs/adr/0001-astronomical-year-numbering.md`) to `ProfileKeyMoment` in `@o-tempora/shared-types`. During `data-pipeline` output, parse them deterministically from the English source `keyMoments[i].date` against the subject’s lifespan and propagate the exact same numbers into both English and Russian shipped Profile JSONs. Century-only and non-dated phrases omit both fields cleanly.
2. Add optional `backlinks?: readonly ProfileConnection[]` to `Profile` in `@o-tempora/shared-types`. During `data-pipeline` output, invert all resolved outgoing `connections` across approved Profiles per locale (excluding self-links, sorted deterministically by source `fameScore` descending then `slug` ascending) and embed them into each target `profiles/<locale>/<slug>.json`.
3. Validate during slug assignment (`assertNoReservedSlugs`) that no entity slug collides with `RESERVED_ROOT_SLUGS` or 2-letter locale codes.

## Consequences

- Opening a Profile Page requires a single Profile JSON fetch with zero client-side date regexes and zero extra backlink requests.
- English and Russian Profile timelines plot identical numeric coordinates for every Key Moment.
- `verifyBuiltProfiles` validates both `connections` and `backlinks` slugs and lanes.
