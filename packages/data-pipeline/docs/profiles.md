# Profiles Pipeline & Coordinator Playbook

A **Profile** replaces an entity’s Wikipedia **Description** with an overview, **Key Moments**, up to four **Interesting Facts**, and **Connections**. English authoring and Russian translation are decoupled workflows sharing one CLI (`npm run profiles --workspace packages/data-pipeline -- <command>`; pass `--help` for full syntax), four Zod handoff schemas, and gitignored workspace `packages/data-pipeline/.work/`.

## Roles & Model Pinning

Your **main chat session acts as Coordinator** (default batch size: **3 QIDs**), dispatching fresh worker subagents defined under `prompts/` (shimmed in `.claude/agents/`, `.agents/agents/`, and `.codex/agents/`):

| Role | Tier & Harness Models | Prompt |
|---|---|---|
| Coordinator (main chat) | Lightweight (`Gemini Helium (Low)` / `haiku` / `gpt-6.1-terra` low) — CLI orchestration only | — (this playbook) |
| `profile-writer` | Flagship (`Gemini Neon (High)`, `Medium` for `revise` / `opus` / `gpt-6.2-sol` high) | [profile-writer.md](../prompts/profile-writer.md) |
| `profile-checker` | Flagship (`Gemini Neon (High)`, `Medium` for `recheck` / `opus` / `gpt-6.2-sol` high) | [profile-checker.md](../prompts/profile-checker.md) |
| `profile-translator` | Mid-tier (`Gemini Helium (Medium)` / `sonnet` / `gpt-6.2-sol` medium) | [profile-translator.md](../prompts/profile-translator.md) |
| `profile-translation-checker` | Mid-tier (`Gemini Helium (Medium)` / `sonnet` / `gpt-6.2-sol` medium) | [profile-translation-checker.md](../prompts/profile-translation-checker.md) |

- **AGY pinning:** Keep `model: inherit` in `.agents/agents/profile-writer.md`, `profile-checker.md`, `profile-translator.md`, and `profile-translation-checker.md` — fixed frontmatter tiers (`pro`, `flash`) override `invoke_subagent`’s `Model` argument, and `.agents/agents/*.md` edits only apply in a new session. When pinning a model in the brief, include its exact provenance fields so the worker records them in `.work/<QID>/`: `Gemini Neon (High)` → `gemini-4-neon` + `high`; `Gemini Neon (Medium)` → `gemini-4-neon` + `medium`; `Gemini Helium (Medium)` → `gemini-4-helium` + `medium` (for `writerModel`/`revisorModel`/`checkerModel`/`translatorModel` and `*ThinkingLevel`).
- **Codex option:** `gpt-6.2-astra` (`medium`) works for writer/checker; `gpt-6.2-sol` (`high`) uses fewer tokens.
- **Network commands:** `prepare` and `fetch-source` need outbound network access (run outside the sandbox in sandboxed harnesses).

## English Workflow

1. **Pick a batch:** Run `status --locale=en --stage=missing --limit=10` (or use QIDs given in chat).
2. **Prepare sequentially:** Run `prepare --locale=en --qids=Q1,Q2,Q3` so Wikipedia articles are cached politely into `.work/sources/` and `.work/<QID>/en.brief.json` is written before parallel workers launch.
3. **Draft in parallel (up to 3 QIDs):** Dispatch one fresh `profile-writer` (`mode: draft`) per QID until each produces a validated `.work/<QID>/en.draft.json`. Bracket every worker dispatch with [Timing marks](#timing).
4. **Check in parallel:** Dispatch one fresh `profile-checker` (`mode: check`) per validated draft until each produces a validated `.work/<QID>/en.check.json`.
   - **Polish fast path:** For pure English language fixes (typos, grammar, awkward phrasing, misleading bold; no factual defects), `profile-checker` applies `en.patch.json` via `apply-patch <QID> --locale=en --polish` and writes a passing `en.check.json`, allowing direct `promote` (`revised: true`, `polisher` defaults to checker).
5. **Resolve every QID:** Run each QID through the **Verdict Loop** below before summarizing.
6. **Batch summary (done when all three are reported):** List every promoted QID, list every `needs-review` QID with its blocker, append any newly worker-reported `blockedHost` domains alphabetically to `src/profiles/bot-wall-hosts.txt`, and prompt the user to review `git diff`.

## Russian Workflow

Runs independently over committed approved English Profiles:

1. **Pick a batch:** Run `status --locale=ru --stage=missing,stale --limit=10` (or explicit `--qids=...`).
2. **Prepare sequentially:** Run `prepare --locale=ru --qids=Q1,Q2,Q3` (writes `.work/<QID>/ru.brief.json` with `.en.json`, `sourceHash`, dataset Russian names, and cached RU Wikipedia when available).
3. **Translate & check:** Dispatch `profile-translator` (`mode: draft`) → validated `ru.draft.json` → fresh `profile-translation-checker` (`mode: check`), bracketing each dispatch with [Timing marks](#timing) (`--locale=ru`).
   - **Polish fast path:** For pure Russian phrasing/calque fixes (no factual defects), `profile-translation-checker` applies `ru.patch.json` via `apply-patch <QID> --locale=ru --polish` and writes a passing `ru.check.json`, allowing direct `promote` (`revised: true`, `polisher` defaults to checker).
4. **Resolve & summarize:** Run every QID through the **Verdict Loop**, then report promoted and `needs-review` QIDs and prompt for `git diff` review.

## Verdict Loop

- `pass` → `promote <QID> --locale=<en|ru> --harness=<codex|claude|agy>`. Pass `--<role>-model` / `--<role>-thinking-level` only as fallback overrides if a worker omitted them or wrote a generic alias (`pro`, `opus`).
- `revise` → dispatch **max 1 targeted patch** (`mode: revise`, applying via `apply-patch`), then **max 1 scoped `recheck`** to a fresh checker (`mode: recheck`). Promote if `recheck` passes; otherwise leave in `.work/<QID>/` (reported as `needs-review` by `status`).
- `escalate` → leave in `.work/<QID>/` as `needs-review` and continue the batch.

## Timing

Every CLI run (except `timing`) appends its wall-clock, Node boot time, QIDs, and nested spans (`load-subjects`, per-URL `fetch-source.url` with `cached`, `wikidata.ru-sitelink`) to gitignored `.work/timings.jsonl`. Set `PROFILES_TIMINGS_FILE=<path>` to log an experiment separately. Workers pass `--qid=<QID>` to `fetch-source` and `find-entity` so those runs are attributed to a Profile.

The Coordinator records worker wall-clock, using the worker mode as the stage:

- **Right before dispatch:** `timing start <draft|check|revise|recheck> --qids=Q1,Q2,Q3 --locale=<en|ru> --model=<exact id> --thinking-level=<level>`
- **As each worker returns:** `timing end <stage> --qids=<QID> --locale=<en|ru> --outcome=<pass|revise|escalate|failed>`

`timing report [--qids=...] [--since=<ISO timestamp>]` prints p50/p90/max per agent stage (grouped by model and thinking level), command, and span, plus per-QID timelines, the slowest network spans, and unmatched starts. Each stage's `cliMs` is CLI time inside it; the remainder is model, tool, npm, and harness time. A QID-less command is attributed only when exactly one stage was running.

## CLI Gotchas & Storage

Run `npm run profiles --workspace packages/data-pipeline -- --help` for full command flags. Non-obvious behavior:

- `status`: defaults to `--scope=mainstream`, sorted by Detail Level and Fame Score. A valid `recheck` supersedes `check`; unresolved `revise`/`escalate` verdicts report as `needs-review`.
- `fetch-source`: fetches multiple URLs in parallel without aborting on individual failures, caches clean Markdown in `.work/sources/<hash>.md`, and fails fast on `src/profiles/bot-wall-hosts.txt` (pre- and post-redirect), 403/PDF/tiny pages — reporting newly encountered 403/bot-wall domains as `blockedHost`.
- `find-entity`: offline lookup across all dataset entities for picking Connection QIDs.
- `apply-patch`: default mode mechanically enforces `recheck.json` (else `check.json`) `blockers[].path`; `--polish` ignores verdicts and rejects `null` drops. `promote` treats a patch next to a passing `check.json` (no `recheck.json`) as a polish.
- `validate-committed`: runs automatically via `.husky/pre-commit` when committed profile files are staged.
- **Committed truth:** Approved Profiles live at `data/raw/profiles/<lane>/<QID>-<slug>.<locale>.json` (`StoredProfileSchema`; `.ru.json` records `meta.sourceHash`). `promote` refuses overwrites without `--force` and stamps advisory provenance (`roles`, `harness`, `promptVersion`, `promptHash`, `approval`, `revised`; legacy flat `writerModel`/`checkerModel` remain accepted).
- **Manual resolution:** After hand-editing `.work/<QID>/<locale>.draft.json`, promote with `promote <QID> --locale=<locale> --human-approved`.
- **Publication:** See [data-flow.md](data-flow.md) for how `build-data` validates committed Profiles, handles drifted `subjectDates`/`sourceHash`, and emits `dist/data/profiles/`.
