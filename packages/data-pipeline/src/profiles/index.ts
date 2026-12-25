import { fileURLToPath } from 'node:url';
import {
  type ProfileHarness,
  ProfileHarnessSchema,
  type ProfileLocale,
  ProfileLocaleSchema,
} from '../profile-model/index.ts';
import { loadSubjects } from '../transform/assemble.ts';
import { fetchSource, fetchSources } from './sources.ts';
import { SOURCES_DIR } from './store.ts';
import { findEntities } from './subjects.ts';
import {
  AgentStageSchema,
  appendTimingRecord,
  enableTimings,
  readTimings,
  recordCommand,
  summarizeTimings,
  TIMINGS_PATH,
  timeSpanSync,
} from './timing.ts';
import {
  createProfileWorkspace,
  type ProfileStage,
  type StatusScope,
  type WorkArtifactKind,
} from './workflow.ts';

interface ParsedArgs {
  positional: string[];
  flags: Record<string, string | true>;
}

function parseArgs(argv: string[]): ParsedArgs {
  const positional: string[] = [];
  const flags: Record<string, string | true> = {};
  for (const arg of argv) {
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq === -1) {
        flags[arg.slice(2)] = true;
      } else {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function flagString(
  flags: Record<string, string | true>,
  name: string,
): string | undefined {
  const value = flags[name];
  return typeof value === 'string' ? value : undefined;
}

function parseLocale(flags: Record<string, string | true>): ProfileLocale {
  const raw = flagString(flags, 'locale') ?? 'en';
  const parsed = ProfileLocaleSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid --locale="${raw}" (expected "en" or "ru")`);
  }
  return parsed.data;
}

function parseQidList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function loadSubjectsTimed(options?: Parameters<typeof loadSubjects>[0]) {
  return timeSpanSync('load-subjects', {}, () => loadSubjects(options));
}

const QID_POSITIONAL_COMMANDS = new Set([
  'prepare',
  'validate',
  'apply-patch',
  'promote',
]);
const LOCALE_COMMANDS = new Set([
  'status',
  'prepare',
  'validate',
  'apply-patch',
  'promote',
]);

function commandQids(
  command: string,
  { positional, flags }: ParsedArgs,
): string[] {
  const qids = new Set([
    ...parseQidList(flagString(flags, 'qids')),
    ...parseQidList(flagString(flags, 'qid')),
  ]);
  if (QID_POSITIONAL_COMMANDS.has(command)) {
    for (const item of positional) {
      if (/^Q\d+$/.test(item)) qids.add(item);
    }
  }
  return [...qids];
}

function commandLocale(
  command: string,
  { flags }: ParsedArgs,
): ProfileLocale | undefined {
  if (!LOCALE_COMMANDS.has(command)) return undefined;
  const parsed = ProfileLocaleSchema.safeParse(
    flagString(flags, 'locale') ?? 'en',
  );
  return parsed.success ? parsed.data : undefined;
}

function parseHarness(
  flags: Record<string, string | true>,
): ProfileHarness | undefined {
  const raw = flagString(flags, 'harness');
  if (raw === undefined) return undefined;
  const parsed = ProfileHarnessSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `Invalid --harness="${raw}" (expected "codex", "claude", or "agy")`,
    );
  }
  return parsed.data;
}

function parseWorkArtifactKind(
  flags: Record<string, string | true>,
): WorkArtifactKind {
  const raw = flagString(flags, 'kind') ?? 'draft';
  if (
    raw === 'draft' ||
    raw === 'patch' ||
    raw === 'check' ||
    raw === 'recheck'
  ) {
    return raw;
  }
  throw new Error(
    `Unknown --kind="${raw}" (expected draft|patch|check|recheck)`,
  );
}

const HELP = `Usage: npm run profiles --workspace packages/data-pipeline -- <command> [options]

Commands:
  status [--locale=en|ru] [--scope=legendary|mainstream|all] [--stage=...] [--qids=Q1,Q2] [--limit=N]
  prepare --qids=Q1,Q2 [--locale=en|ru] [--refresh]
  fetch-source <url...> [--refresh] [--qid=Q1]
  find-entity <query...> [--limit=N] [--qid=Q1]
  validate <qid> [--locale=en|ru] [--kind=draft|patch|check|recheck] [--file=<path>]
  validate-committed [file...]
  apply-patch <qid> [--locale=en|ru] [--polish]
  promote <qid> [--locale=en|ru] [--harness=codex|claude|agy] [--<role>-model=<id>] [--<role>-thinking-level=<level>] [--force] [--human-approved]
  timing start <draft|check|revise|recheck> --qids=Q1,Q2 [--locale=en|ru] [--model=<id>] [--thinking-level=<level>]
  timing end <draft|check|revise|recheck> --qids=Q1 [--locale=en|ru] [--outcome=<pass|revise|escalate|failed>]
  timing report [--qids=Q1,Q2] [--since=<ISO timestamp>]`;

async function main(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  if (!command || command === '--help' || command === '-h') {
    console.log(HELP);
    return;
  }

  const { positional, flags } = parseArgs(rest);

  switch (command) {
    case 'status': {
      const locale = parseLocale(flags);
      const scopeRaw = flagString(flags, 'scope') ?? 'mainstream';
      if (
        scopeRaw !== 'legendary' &&
        scopeRaw !== 'mainstream' &&
        scopeRaw !== 'all'
      ) {
        throw new Error(`Invalid --scope="${scopeRaw}"`);
      }
      const qids = parseQidList(flagString(flags, 'qids'));
      const stageRaw = flagString(flags, 'stage');
      const stages = stageRaw
        ? (stageRaw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean) as ProfileStage[])
        : undefined;
      const limitRaw = flagString(flags, 'limit');
      const limit = limitRaw !== undefined ? Number(limitRaw) : undefined;
      if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
        throw new Error(`Invalid --limit="${limitRaw}"`);
      }
      const workspace = createProfileWorkspace({
        subjects: () => loadSubjectsTimed({ readOnly: true }),
      });
      const result = await workspace.status({
        locale,
        scope: scopeRaw as StatusScope,
        qids: qids.length > 0 ? qids : undefined,
        stages,
        limit,
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    case 'prepare': {
      const locale = parseLocale(flags);
      const qids = [...parseQidList(flagString(flags, 'qids')), ...positional];
      if (qids.length === 0) {
        throw new Error('prepare requires --qids=Q1,Q2 or positional QIDs');
      }
      const workspace = createProfileWorkspace({
        subjects: () => loadSubjectsTimed(),
      });
      const result = await workspace.prepare({
        qids,
        locale,
        refresh: flags.refresh === true,
      });
      console.log(JSON.stringify({ locale, prepared: result }, null, 2));
      return;
    }

    case 'fetch-source': {
      const flagUrl = flagString(flags, 'url');
      const urls =
        positional.length > 0 ? positional : flagUrl ? [flagUrl] : [];
      if (urls.length === 0) {
        throw new Error('fetch-source requires at least one URL');
      }
      if (urls.length === 1 && urls[0] !== undefined) {
        const summary = await fetchSource(urls[0], {
          sourcesDir: SOURCES_DIR,
          refresh: flags.refresh === true,
        });
        console.log(JSON.stringify(summary, null, 2));
        return;
      }
      const results = await fetchSources(urls, {
        sourcesDir: SOURCES_DIR,
        refresh: flags.refresh === true,
      });
      console.log(JSON.stringify({ results }, null, 2));
      if (results.every((item) => !item.ok)) {
        process.exitCode = 1;
      }
      return;
    }

    case 'find-entity': {
      if (positional.length === 0) {
        throw new Error('find-entity requires one or more search queries');
      }
      const limitRaw = flagString(flags, 'limit');
      const limit = limitRaw !== undefined ? Number(limitRaw) : 5;
      const subjects = loadSubjectsTimed();
      const matches: Record<string, ReturnType<typeof findEntities>> = {};
      const noMatch: string[] = [];
      for (const query of positional) {
        const hits = findEntities(subjects, query, limit);
        if (hits.length > 0) {
          matches[query] = hits;
        } else {
          noMatch.push(query);
        }
      }
      const output = noMatch.length > 0 ? { ...matches, noMatch } : matches;
      console.log(JSON.stringify(output, null, 2));
      return;
    }

    case 'validate': {
      const qid = positional[0] ?? flagString(flags, 'qid');
      const locale = parseLocale(flags);
      const kind = parseWorkArtifactKind(flags);
      const filePath = flagString(flags, 'file');
      const workspace = createProfileWorkspace({
        subjects: () => loadSubjectsTimed(),
      });
      const result = await workspace.validate({ qid, locale, kind, filePath });
      console.log(JSON.stringify(result, null, 2));
      if (!result.ok) process.exitCode = 1;
      return;
    }

    case 'validate-committed': {
      const workspace = createProfileWorkspace({
        subjects: () => loadSubjectsTimed({ readOnly: true }),
      });
      const result = await workspace.validateCommitted(
        positional.length > 0 ? positional : undefined,
      );
      console.log(JSON.stringify(result, null, 2));
      if (!result.ok) process.exitCode = 1;
      return;
    }

    case 'apply-patch': {
      const qid = positional[0] ?? flagString(flags, 'qid');
      if (!qid) throw new Error('apply-patch requires <qid>');
      const locale = parseLocale(flags);
      const workspace = createProfileWorkspace({
        subjects: () => loadSubjectsTimed(),
      });
      const result = await workspace.applyPatch({
        qid,
        locale,
        polish: flags.polish === true,
      });
      console.log(JSON.stringify(result, null, 2));
      if (!result.ok) process.exitCode = 1;
      return;
    }

    case 'promote': {
      const qid = positional[0] ?? flagString(flags, 'qid');
      if (!qid) throw new Error('promote requires <qid>');
      const locale = parseLocale(flags);
      const harness = parseHarness(flags);
      const workspace = createProfileWorkspace({
        subjects: () => loadSubjectsTimed(),
      });
      const result = await workspace.promote({
        qid,
        locale,
        force: flags.force === true,
        humanApproved: flags['human-approved'] === true,
        writerModel: flagString(flags, 'writer-model'),
        writerThinkingLevel: flagString(flags, 'writer-thinking-level'),
        translatorModel: flagString(flags, 'translator-model'),
        translatorThinkingLevel: flagString(flags, 'translator-thinking-level'),
        checkerModel: flagString(flags, 'checker-model'),
        checkerThinkingLevel: flagString(flags, 'checker-thinking-level'),
        revisorModel: flagString(flags, 'revisor-model'),
        revisorThinkingLevel: flagString(flags, 'revisor-thinking-level'),
        polisherModel: flagString(flags, 'polisher-model'),
        polisherThinkingLevel: flagString(flags, 'polisher-thinking-level'),
        recheckerModel: flagString(flags, 'rechecker-model'),
        recheckerThinkingLevel: flagString(flags, 'rechecker-thinking-level'),
        harness,
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    case 'timing': {
      const [action, stageRaw] = positional;
      const qids = parseQidList(flagString(flags, 'qids'));
      if (action === 'report') {
        const { records, skippedLines } = await readTimings();
        const report = summarizeTimings(
          records,
          {
            qids: qids.length > 0 ? qids : undefined,
            since: flagString(flags, 'since'),
          },
          skippedLines,
        );
        console.log(JSON.stringify({ file: TIMINGS_PATH, ...report }, null, 2));
        return;
      }
      if (action !== 'start' && action !== 'end') {
        throw new Error('timing requires start, end, or report');
      }
      const stage = AgentStageSchema.safeParse(stageRaw);
      if (!stage.success) {
        throw new Error(
          `Invalid timing stage "${stageRaw ?? ''}" (expected draft|check|revise|recheck)`,
        );
      }
      if (qids.length === 0) {
        throw new Error(`timing ${action} requires --qids=Q1,Q2`);
      }
      const locale = parseLocale(flags);
      const at = new Date().toISOString();
      const model = flagString(flags, 'model');
      const thinkingLevel = flagString(flags, 'thinking-level');
      const outcome = flagString(flags, 'outcome');
      for (const qid of qids) {
        appendTimingRecord({
          kind: 'agent',
          phase: action,
          stage: stage.data,
          qid,
          locale,
          at,
          ...(action === 'start' && model ? { model } : {}),
          ...(action === 'start' && thinkingLevel ? { thinkingLevel } : {}),
          ...(action === 'end' && outcome ? { outcome } : {}),
        });
      }
      console.log(
        JSON.stringify({ phase: action, stage: stage.data, locale, qids, at }),
      );
      return;
    }

    default:
      throw new Error(
        `Unknown command "${command}". Run with --help for usage.`,
      );
  }
}

async function runCli(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  const timed =
    command !== undefined && command !== 'timing' && !command.startsWith('-');
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  if (timed) enableTimings();
  let error: unknown;
  try {
    await main(argv);
  } catch (caught: unknown) {
    error = caught;
    console.error(caught instanceof Error ? caught.message : String(caught));
    process.exitCode = 1;
  }
  if (timed) {
    const args = parseArgs(rest);
    recordCommand({
      name: command,
      qids: commandQids(command, args),
      locale: commandLocale(command, args),
      startedAt,
      t0,
      error,
      failed:
        error !== undefined ||
        (process.exitCode !== undefined && Number(process.exitCode) !== 0),
    });
  }
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  void runCli(process.argv.slice(2));
}
