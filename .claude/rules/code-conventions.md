# Code Conventions

<!-- Shared code conventions across both packages. Read before implementing shared/cross-package code. Package-specific conventions: packages/web/docs/code-conventions.md · packages/data-pipeline/docs/code-conventions.md -->

## Date handling
- No Temporal API/polyfill. Years are plain signed integers end-to-end (astronomical numbering — `docs/adr/0001-astronomical-year-numbering.md`); native `Date` is only for reading the current calendar year (`shared/lib/date/dates.ts`'s `today()`).

## Data and Storage

- No database, no backend. `packages/data-pipeline/dist/data/` is the only dataset the app reads, built offline from committed `packages/data-pipeline/data/raw/` — never hand-edited.


## Comments 
- NEVER add edit history, changelogs, diff descriptions, or ticket numbers to inline code comments.
- Do not document the "decision history" or trials of past modifications inside the code.
- Write code to be self-documenting; use comments only to explain complex logic "why", not "what changed".
