---
status: accepted
date: 2026-12-25
---

# Retire Conflict `parentId` nesting in favor of Profile Connections

## Context

[ADR 0009](0009-wars-sourced-from-curated-list-plus-container-nesting.md) introduced an optional `parentId` field (and a 3-level nesting check) on Conflicts so umbrella wars could contain sub-conflicts. In practice, only 17 of 360 curated conflicts ever carried `parentId`, major sub-events such as *Battle of Stalingrad* and *The Holocaust* were not nested, and **Profile** **Connections** (plus precomputed incoming `backlinks` from [ADR 0027](0027-profile-backlinks-and-moment-years.md)) already express richer, editorially explained links between conflicts.

## Decision

1. Remove `parentId` from `Conflict` and `ConflictEvent` in `@o-tempora/shared-types`, from `conflicts-curated.raw.json` and `conflicts-curated-enriched.raw.json`, and from `data-pipeline` fetch/transform validation (`validateParentChain`).
2. Remove `parentId` / `isSubConflict` boosting, the `part of conflict` badge, and World Events sub-conflict collapsing in `web`'s Profile Page; all conflicts compete on fame, region, and authored Connections/backlinks.
3. Backfill the 5 unlinked former `parentId` children of World War II (`Q362`) as authored **Connections** in both English and Russian Profiles.

## Consequences

- Curated Conflicts remain sourced from `conflicts-curated.raw.json` plus Wikidata enrichment (the rest of ADR 0009 still stands); only the `parentId`/Container nesting mechanism is retired.
- No separate structural hierarchy needs to be curated or validated across 360 conflicts; relationships between conflicts live in Profile **Connections** and automatic incoming `backlinks`.
- Unconnected sub-conflicts are no longer collapsed under a parent conflict in other Profiles' World Events lists.
