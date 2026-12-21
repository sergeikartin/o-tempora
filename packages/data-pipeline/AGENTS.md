# packages/data-pipeline

The on-demand Node.js and TypeScript pipeline is the sole producer of built datasets. Its stages are Fetch → Score and Tag → Output. Commit raw snapshots under `data/raw/`; `build-data` generates the gitignored `dist/data/` artifact exported to `web` (`docs/adr/0012-pipeline-owns-built-dataset-artifact.md`).

## Commands

Run from the repo root with `npm run <script> --workspace packages/data-pipeline`.

| Script | Purpose |
|---|---|
| `fetch` | Refresh raw data. Add `-- --lane=<people\|conflicts\|milestones>` or `-- --qids=Q1,Q2` to narrow the run. Combine the flags as needed. Run one fetch at a time to respect Wikipedia pacing. |
| `build-data` | Build datasets, Detail buckets, and approved Profiles into gitignored `dist/data/`. |
| `ensure-data` | Rebuild `dist/data/` only if missing or stale against `data/raw/`, `src/`, and `shared-types`. |
| `test`, `typecheck`, `lint` | Run the Node tests, TypeScript or package-root Biome checks. Use `lint:fix` to apply fixes. The pre-commit hook checks staged files. |

## Docs

- Read the data flow before changing sources, curation, scoring, tags or output. [Data flow](docs/data-flow.md)
- Read the Profile workflow for planning, writing, verification or translation. [Profiles](docs/profiles.md)
- Read the package conventions before implementing pipeline changes. [Conventions](docs/code-conventions.md)
- Read relevant decisions before changing pipeline architecture. [ADRs](docs/adr/)
