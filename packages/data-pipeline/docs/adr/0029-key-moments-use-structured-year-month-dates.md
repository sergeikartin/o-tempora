---
status: accepted
date: 2026-12-27
---

# Key Moments store structured `at`/`period` (`YearMonth`) dates in English Profiles

## Context

[ADR 0027](0027-profile-backlinks-and-moment-years.md) derived flat `startYear`/`endYear` coordinates for **Key Moments** by regex-parsing English `date` strings in `data-pipeline/src/output/moment-years.ts`. That approach had two structural drawbacks:

1. **Divergent date model:** Every other timeline entity (`Person`, `Conflict`, `Milestone`) uses `@o-tempora/shared-types` `YearMonth` (`{ year, month?, approximate? }`) with `at` (point) or `period` (`{ start, end }`), while `ProfileKeyMoment` invented flat `startYear`/`endYear` fields that lacked `month` precision and per-endpoint `approximate` flags.
2. **Brittle regex heuristics:** Free-text parsing silently dropped abbreviated months, seasons, and mixed ranges (`15 Sep 1916`, `Spring 1962`, `1961–early 1962`, `c. 1180 BC (legend)`) and had to guess whether circa qualifiers (`c. A–B`, `AD 30 or 33`) applied to one or both endpoints.

## Decision

1. **Unify `ProfileKeyMoment` on `YearMonth`:** Replace `startYear`/`endYear` on `ProfileKeyMoment` in `@o-tempora/shared-types` with mutually exclusive optional `at: YearMonth` (single point) or `period: { start: YearMonth; end: YearMonth }` (span), omitting both for century-only or undated moments.
2. **Author in committed English Profiles, inherit in Russian:** Add `at` / `period` to `KeyMomentSchema` and backfill all committed `.en.json` Profiles. Keep `at` / `period` authoritative on `.en.json` (excluded from `computeEnglishSourceHash`, omitted from `.ru.json` drafts and `ru.brief.json`), and copy them into both English and Russian built Profile JSONs in `shipProfiles`.
3. **Retire build-time regex parsing:** Delete `src/output/moment-years.ts` and validate structural invariants (mutually exclusive `at`/`period`, `period.end > period.start`, BCE astronomical-year off-by-one guard, and omission in Russian drafts) in `validateDraft` and `StoredProfileSchema`.

## Consequences

- One unified `YearMonth` / `at` / `period` date representation is shared across People, Conflicts, Milestones, and Key Moments, allowing `web` to position Key Moments (including month precision and per-endpoint approximate-date dots) through the same `EntitySpan` / `yearMonthToFractionalYear` primitives.
- Backfilling or adjusting structured timeline coordinates in `.en.json` does not invalidate Russian `sourceHash` translations.
- Replaces Decision 1 of [ADR 0027](0027-profile-backlinks-and-moment-years.md) (Decisions 2 and 3 — incoming `backlinks` and reserved root slug checks — remain active).
