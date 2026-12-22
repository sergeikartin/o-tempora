# Profiles Pipeline & Coordinator Playbook

A **Profile** replaces the Wikipedia **Description** in the detail panel with an overview, **Key Moments**, up to four **Interesting Facts**, and **Connections**. English authoring and Russian translation are decoupled workflows sharing one lean CLI (`npm run profiles --workspace packages/data-pipeline -- <command>`), four Zod handoff schemas, and a gitignored workspace at `packages/data-pipeline/.work/`.

## Roles & Coordination

Your **main chat session acts as Coordinator** (default batch concurrency: **3 entities**), dispatching fresh worker subagents defined once under `prompts/` with thin shims across `.claude/agents/`, `.agents/agents/`, and `.codex/agents/`:

| Role | Tier | Prompt |
|---|---|---|
| Coordinator (main chat) | Lightweight (`Gemini Helium (Low)` in AGY; `haiku` in Claude; `gpt-6.1-terra` low in Codex) — pure CLI orchestration, worker models are pinned | — (this playbook) |
| `profile-writer` | Flagship (`Gemini Neon (High)` in AGY; `opus` in Claude; `gpt-6.2-sol` + `high` in Codex; use `Gemini Neon (Medium)` for AGY `revise`) | [profile-writer.md](../prompts/profile-writer.md) |
| `profile-checker` | Flagship (`Gemini Neon (High)` in AGY; `opus` in Claude; `gpt-6.2-sol` + `high` in Codex; use `Gemini Neon (Medium)` for AGY `recheck`) | [profile-checker.md](../prompts/profile-checker.md) |
| `profile-translator` | Mid-tier (`flash` / `sonnet` in AGY/Claude; `gpt-6.2-sol` + `medium` in Codex) | [profile-translator.md](../prompts/profile-translator.md) |
| `profile-translation-checker` | Mid-tier (`flash` / `sonnet` in AGY/Claude; `gpt-6.2-sol` + `medium` in Codex) | [profile-translation-checker.md](../prompts/profile-translation-checker.md) |

For the Codex writer and checker, `gpt-6.2-astra` with `medium` reasoning is another option; `gpt-6.2-sol` with `high` reasoning uses fewer tokens.

### English Workflow (Coordinator Steps)
1. **Pick a batch:** Run `status --locale=en --stage=missing --limit=10` (or use QIDs chosen in chat).
2. **Prepare sequentially:** Run `prepare --locale=en --qids=Q1,Q2,Q3` (requires outbound network — run outside the sandbox in sandboxed harnesses) so English Wikipedia articles are fetched politely into `.work/sources/` and `.work/<QID>/en.brief.json` is written before parallel Writers launch.
3. **Draft in parallel (up to 3 QIDs):** Launch one fresh `profile-writer` subagent per QID (`mode: draft`; in AGY, pin `Model: "Gemini Neon (High)"` and include `writerModel: "gemini-4-neon"`, `writerThinkingLevel: "high"` in the brief). When the Coordinator pins a specific model ID and thinking level, include them in the brief so the subagent writes them into `en.draft.json`. Each Writer fetches/caches any extra cited pages via `fetch-source`, looks up Connections offline via `find-entity`, writes `.work/<QID>/en.draft.json`, and runs `validate <QID> --locale=en`.
4. **Check in parallel:** For each validated draft, launch one fresh `profile-checker` subagent (`mode: check`; in AGY, pin `Model: "Gemini Neon (High)"` and include `checkerModel: "gemini-4-neon"`, `checkerThinkingLevel: "high"` in the brief). The Checker reads cached `sourceUrl` Markdown files directly, runs independent web searches on risky claims/Interesting Facts/myths, writes `.work/<QID>/en.check.json` (with its exact `checkerModel` and `checkerThinkingLevel`), and runs `validate <QID> --locale=en --kind=check`.
5. **Handle verdicts (never interrupt mid-batch):**
   - `pass` → run `promote <QID> --locale=en --harness=<codex|claude|agy>` (writes clean `data/raw/profiles/<lane>/<QID>-<slug>.en.json` using each role's model and thinking level recorded in `.work/<QID>/`; `--<role>-model` / `--<role>-thinking-level` flags are only needed as overrides if a subagent omitted them or wrote a generic alias like `pro`/`opus`).
   - `revise` → dispatch **1 targeted revision** to `profile-writer` (`mode: revise`, in AGY pin `Model: "Gemini Neon (Medium)"` with `revisorModel: "gemini-4-neon"`, `revisorThinkingLevel: "medium"`; writes `en.patch.json` and runs `apply-patch <QID> --locale=en`), then **1 scoped re-check** to a fresh `profile-checker` (`mode: recheck`, in AGY pin `Model: "Gemini Neon (Medium)"` with `checkerModel: "gemini-4-neon"`, `checkerThinkingLevel: "medium"`; writes `en.recheck.json`). If `recheck` returns `pass`, run `promote <QID> --locale=en --harness=<codex|claude|agy>`; otherwise leave it in `.work/<QID>/` (automatically reported as `needs-review` by `status`).
   - `escalate` → leave in `.work/<QID>/` as `needs-review` and continue the batch.
6. **Batch summary:** Report promoted QIDs, any `needs-review` QIDs with their blockers, and remind the user to review the `git diff`.

### Russian Workflow (Coordinator Steps)
Run independently over current approved English Profiles:
1. Run `status --locale=ru --stage=missing,stale --limit=10` (or explicit `--qids=...`).
2. Run `prepare --locale=ru --qids=Q1,Q2,Q3` — writes `.work/<QID>/ru.brief.json` with the committed `.en.json`, `sourceHash`, dataset Russian names (`nameRu`, `connectionNamesRu`), and cached Russian Wikipedia Markdown (when available).
3. Dispatch `profile-translator` (`mode: draft`) → `validate <QID> --locale=ru` → fresh `profile-translation-checker` (`mode: check`).
4. Apply the verdict rule: for pure Russian phrasing/calque fixes (no factual defects), `profile-translation-checker` applies `ru.patch.json` directly via `apply-patch <QID> --locale=ru --polish` and writes a passing `ru.check.json` so `promote <QID> --locale=ru --harness=<codex|claude|agy>` succeeds without an extra round (`revised: true`, recording `meta.roles.polisher` defaulting to the checker). Otherwise: `pass` → `promote <QID> --locale=ru --harness=<codex|claude|agy>`; `revise` → max 1 patch (`apply-patch`, with `revisorModel`/`revisorThinkingLevel` in `ru.patch.json`) + 1 scoped `recheck` → `promote <QID> --locale=ru --harness=<codex|claude|agy>`; still blocked or `escalate` → `needs-review`. Pass `--<role>-model` / `--<role>-thinking-level` only as fallback overrides if a subagent omitted or misreported them.

## CLI Commands

Run from repo root: `npm run profiles --workspace packages/data-pipeline -- <command>`.

| Command | Purpose |
|---|---|
| `status [--locale=en\|ru] [--scope=legendary\|mainstream\|all] [--stage=...] [--qids=...] [--limit=N]` | Reports each entity’s stage (`missing`, `approved`, `stale`, `needs-review`, or `awaiting-english` for `ru`). Unresolved `revise` and `escalate` verdicts are `needs-review`; a valid recheck takes precedence over the initial check. Default scope is `mainstream` sorted by Detail Level and Fame Score. |
| `prepare --qids=Q1,Q2 [--locale=en\|ru] [--refresh]` | Sequentially fetches Wikipedia (EN or RU via Wikidata sitelink) into `.work/sources/` and writes `.work/<QID>/<locale>.brief.json`. Requires outbound network access (run outside the sandbox in sandboxed harnesses). |
| `fetch-source <url...> [--refresh]` | Fetches one or more public HTTPS HTML/text pages (batching multiple URLs in parallel without aborting on individual failures), converts HTML → clean Markdown in `.work/sources/<hash>.md` (stripping Wikipedia navboxes, citation superscripts, internal `/wiki/` link URLs, and References/External links tails), indexes requested & post-redirect URLs, and prints `{ finalUrl, title, path, lineCount, headings }` (or `{ results: [...] }` for multiple URLs). Requires outbound network access (run outside the sandbox in sandboxed harnesses); fails fast on known bot-walls (`src/profiles/bot-wall-hosts.txt`), 403/PDF/tiny pages. |
| `find-entity <query...> [--limit=N]` | Offline lookup across all 4,611 dataset entities (`qid`, `slug`, `name`, `lane`, `dates`, `tagline`) for picking Connection QIDs. |
| `validate <qid> [--locale=en\|ru] [--kind=draft\|patch\|check\|recheck] [--file=<path>]` | Validates Zod handoffs and deterministic invariants (bold-only markup, `subjectDates`, valid/unique/non-self Connection QIDs, cached `sourceUrl`s for `en`; `sourceHash`, exact alignment, bold, preserved digits/Roman numerals, Cyrillic for `ru`). |
| `apply-patch <qid> [--locale=en\|ru] [--polish]` | Validates `<locale>.patch.json`, merges verbatim, and re-runs `validate`. Default mode mechanically enforces `<locale>.recheck.json`’s `blockers[].path` when present, falling back to `<locale>.check.json`; `--polish` (`ru` only) lets `profile-translation-checker` apply pure language polish directly (rejecting `null` drops) before writing a passing `ru.check.json`. |
| `promote <qid> [--locale=en\|ru] [--harness=codex\|claude\|agy] [--<role>-model=<id>] [--<role>-thinking-level=<level>] [--force] [--human-approved]` | Verifies `validate`, passing `check`/`recheck` (unless `--human-approved`), and required per-role `{ model, thinkingLevel }` provenance read from `.work/<QID>/` (`--<role>-model` / `--<role>-thinking-level` override `writer`, `translator`, `checker`, `revisor`, `polisher`, or `rechecker` when needed); refuses overwrite without `--force`; stamps `roles`, `promptVersion`, `promptHash`, `approval`, and `revised`; and writes `<QID>-<slug>.<locale>.json` to `data/raw/profiles/<lane>/`. |

## Storage & Publication

- **Committed files are truth:** Only approved Profiles live under `data/raw/profiles/<lane>/<QID>-<slug>.<locale>.json` (no committed verification receipts). Both locales share `StoredProfileSchema`; `.ru.json` records `meta.sourceHash`. Advisory staleness metadata (`roles` with per-role `{ model, thinkingLevel }` for `writer`/`translator`, `checker`, and when executed `revisor`/`polisher`/`rechecker`, plus `harness`, `promptVersion`, `promptHash`, `approval`, `revised`) is recorded on `promote` for future refresh prioritization and never blocks `build-data`. Legacy flat `writerModel`/`checkerModel` fields remain accepted on older committed Profiles.
- **Transient state:** Everything in-progress, cached sources, checker verdicts, and `needs-review` items live in gitignored `packages/data-pipeline/.work/`.
- **Manual resolution:** After editing a `needs-review` draft in `.work/<QID>/<locale>.draft.json`, promote it with `promote <QID> --locale=<locale> --human-approved`.
- **Publication:** `npm run build-data --workspace packages/data-pipeline` validates committed Profiles deterministically, takes `sourceUrl`/`isLegend` authoritatively from `.en.json`, warns and skips Profiles whose `meta.subjectDates` or Russian `meta.sourceHash` drifted (falling back to **Description**), writes `dist/data/profiles/<locale>/<slug>.json`, sets `hasProfile`, and verifies Connection parity. `packages/web` ensures `dist/data/` is fresh automatically on `dev`, `test`, and `build`.
