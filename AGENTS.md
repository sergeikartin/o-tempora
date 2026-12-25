# AGENTS.md

<!-- Keep this file short. It's the index — detail lives in docs/. -->
Provide concise, focused responses. Skip non-essential context, and keep examples minimal.

## Project Overview
Read-only interactive timeline of world history with People, Conflicts, and Milestones lanes built from a static dataset.

## Packages

| Package | Role |
|---|---|
| `packages/data-pipeline` | Offline Node pipeline; fetches raw snapshots into `data/raw/` and builds the gitignored dataset artifact in `dist/data/` |
| `packages/shared-types` | Shared TypeScript types and constants read by both `data-pipeline` and `web` |
| `packages/web` | React/D3 frontend that consumes the built dataset artifact from `data-pipeline` |

Read the package’s `AGENTS.md` before working there. Edit `AGENTS.md` as the source for its `CLAUDE.md` import.

## Documentation Map

| Doc | Read when |
|---|---|
| [docs/product-scope.md](docs/product-scope.md) | Making a scope or UX call |
| [docs/troubleshooting.md](docs/troubleshooting.md) | Debugging wrong Conflict start years, dev hydration mismatches, or a blank built page |
| [docs/config-variables.md](docs/config-variables.md) | Touching Locale routing, Detail Level dataset loading, or web debug controls |
| [docs/observability.md](docs/observability.md) | Adding or changing tracked errors or analytics events |
| [docs/deployment.md](docs/deployment.md) | Touching build plugins, routes, CI, or GitHub Pages deploy |
| [docs/adr/](docs/adr/) | Making a system-wide architectural call, or recording one (check `packages/<package>/docs/adr/` for package-scoped decisions) |
| [Issue tracker](docs/agents/issue-tracker.md), [triage labels](docs/agents/triage-labels.md) | Picking up, finishing, filing, or triaging a ticket under `.scratch/` |
| [packages/web/DESIGN.md](packages/web/DESIGN.md), [packages/web/PRODUCT.md](packages/web/PRODUCT.md) | Changing how the UI looks or lays out (DESIGN), or its audience and positioning (PRODUCT) |
| [packages/data-pipeline/docs/profiles.md](packages/data-pipeline/docs/profiles.md) | Generating, verifying, or translating Profiles |
| [GLOSSARY.md](GLOSSARY.md), [docs/agents/domain.md](docs/agents/domain.md) | Exploring the codebase or naming a domain concept |

## Doc upkeep

- Update affected living docs in the same change as current behavior. Describe the current system and keep change history in ADRs and Git. Split docs by task when they outgrow a screen.
- Record architectural decisions (package boundaries, data/loading contracts, URL/routing schemes, or other hard-to-reverse structural trade-offs) in root or package ADRs in the same change; leave routine UX/behavior tweaks to living docs and Git. When replacing an ADR, append a new one with `supersedes`, add `status: superseded` and `superseded-by` to the old ADR’s frontmatter, and preserve its text.
