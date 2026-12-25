# packages/data-pipeline — Conventions

Shared cross-package conventions: [`.claude/rules/code-conventions.md`](../../../.claude/rules/code-conventions.md).

## TypeScript

- Run `.ts` entry points and tests directly with Node (`>=26.0.0`) native type stripping: use explicit `.ts` extensions on relative imports and keep syntax erasable (`erasableSyntaxOnly` in `tsconfig.json`).
- Validate untrusted external inputs (raw Wikidata results, Pantheon CSV, Profile subagent JSON handoffs) at system boundaries before Transform or downstream steps touch them.

## Dependencies

- Prefer hand-rolled parsers for narrow, well-understood formats (`src/fetch/csv.ts`). Add a dependency only for genuinely non-trivial formats (`seek-bzip` for bzip2, `zod` for typed Profile handoff schemas, `node-html-markdown` for HTML-to-Markdown source caching) and document why it is needed.

## Layout

- `src/fetch/` → `src/transform/` → `src/output/` follow the dataset stage order, with `src/output/` strictly terminal (no other module imports from it). Within `src/fetch/`, `wikimedia-client.ts` owns Wikimedia HTTP retry/timeout/pacing behind an injectable `fetchImpl`/`sleep` seam, `fetch-curated-enrichment.ts` unifies Conflicts and Milestones SPARQL enrichment, and stage functions take injectable `{ rawDir, client }` options. `src/transform/` owns scoring, tagging, inclusion, Slug assignment, and canonical `ProfileSubject` assembly (`assemble.ts`).
- `src/profile-model/` is the shared zero-downstream Profile contract leaf (Zod handoff schemas, `ProfileSubject`/`DateSpan`, atomic/committed-Profile storage, and invariant validation). `src/profiles/` sits beside `src/output/` — `ProfileWorkspace` (`workflow.ts`) is the single workflow seam owning all `.work/` state transitions, source fetching, and entity lookup, with `index.ts` as a thin injectable CLI over it — depending one-way on `src/transform/` and `src/profile-model/`.
- `data/raw/` holds committed raw snapshots and approved Profiles; `.work/` holds gitignored transient Profile drafts, verdicts, and cached sources.
