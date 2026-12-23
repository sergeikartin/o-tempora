# packages/data-pipeline

Offline Node.js/TypeScript pipeline: `Fetch → Score and Tag → Output`. Commits raw snapshots under `data/raw/` and builds the gitignored `dist/data/` artifact consumed by `web` ([ADR 0012](../../docs/adr/0012-pipeline-owns-built-dataset-artifact.md)).

## Commands

Scripts live in `package.json`; run from the repo root with `npm run <script> --workspace packages/data-pipeline`. Not obvious from `package.json`:

- `fetch` — accepts `-- --lane=<people|conflicts|milestones>` and/or `-- --qids=Q1,Q2`. Run one fetch at a time to respect Wikipedia rate limits.
- `build-data` / `ensure-data` — builds datasets, Detail buckets, and approved Profiles into `dist/data/`; `ensure-data` skips when fresh against `data/raw/`, `src/`, and `shared-types`.
- `profiles` — Profile authoring/translation CLI (`-- --help` lists subcommands); read [docs/profiles.md](docs/profiles.md) before running.
- `lint` / `lint:fix` — runs package-root Biome config.

## Docs

- [docs/data-flow.md](docs/data-flow.md) — changing sources, curation, scoring, tagging, or dataset/Profile output.
- [docs/profiles.md](docs/profiles.md) — drafting, checking, or translating Profiles.
- [docs/code-conventions.md](docs/code-conventions.md) — implementing pipeline code or adding dependencies.
- [docs/adr/](docs/adr/) — changing pipeline architecture.
