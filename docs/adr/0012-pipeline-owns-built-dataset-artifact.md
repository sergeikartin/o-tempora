---
status: accepted
supersedes: ../../packages/data-pipeline/docs/adr/0004-output-and-publish-are-separate-steps.md
---

# `data-pipeline` owns the built dataset artifact and exports it to `web`

## Context

Previously, `packages/data-pipeline` wrote generated JSON into `data/output/` and a separate `publish-data` script copied it into `packages/shared-types/src/data/`, which was committed to Git. As the number of **Profiles** grew, every Profile commit duplicated raw Profile JSON into `packages/shared-types/src/data/profiles/` alongside churned `marks.*.json` and `details/` buckets (~16 MB of derived files in Git).

Because `build-data` is completely offline, deterministic, and finishes in ~5.5 seconds from committed `packages/data-pipeline/data/raw/`, committing derived outputs adds repository bloat without avoiding network dependencies.

## Decision

- Stop committing built dataset JSON (`marks.*.json`, `details/`, and `profiles/`) to Git. `packages/shared-types` holds only hand-written TypeScript types and constants.
- `packages/data-pipeline` writes all built outputs directly to its own gitignored `dist/data/` directory (with internal caches and `.build-stamp.json` in `dist/`) and exposes them via `package.json` `exports`:
  - `./data/marks.{core,extended}{,.ru}.json` (paired with a committed `.d.ts` declaration so `packages/web` typechecks without requiring `dist/data/` on disk).
  - `./data-dir` exporting `BUILT_DATA_DIR` for Vite plugins and tooling.
- Retire `publish-data`. `build-data` runs `verifyBuiltProfiles` before writing `.build-stamp.json`.
- Add `ensure-data` (`build-data --if-stale`), which hashes `(relPath, size, mtimeMs)` across `data/raw/`, `src/`, and `packages/shared-types/src/index.ts` and skips rebuilding in <100ms when `dist/data/` is fresh. `packages/web` runs `ensure-data` in `predev`, `prebuild`, and `pretest`.
- Keep CI jobs parallel: `data-pipeline` runs `build-data` to validate raw inputs, and `web` ensures `dist/data/` automatically via `pretest`/`prebuild`.

## Consequences

- Adding or editing raw Profiles or snapshots touches only `packages/data-pipeline/data/raw/` in Git; `marks.*.json`, `details/`, and `profiles/` stay atomically in sync on every build.
- Fresh checkouts and `npm run dev`/`test`/`build` work out of the box with a one-time ~5.5s offline build.
- `packages/web` typechecks and pre-commit hooks stay fast and independent of whether `dist/data/` exists.
