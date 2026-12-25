import { fileURLToPath } from 'node:url';
import {
  type ProfileHarness,
  ProfileHarnessSchema,
  type ProfileLocale,
  ProfileLocaleSchema,
} from '../profile-model/index.ts';
import { loadSubjects } from '../transform/assemble.ts';
import {
  AgentStageSchema,
  appendTimingRecord,
  disableTimings,
  enableTimings,
  readTimings,
  recordCommand,
  summarizeTimings,
  TIMINGS_PATH,
  timeSpanSync,
} from './timing.ts';
import {
  createProfileWorkspace,
  PROFILE_ROLE_NAMES,
  type ProfileRoleOverrides,
  type ProfileStage,
  type ProfileWorkspace,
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

function parsePositiveLimit(
  flags: Record<string, string | true>,
): number | undefined {
  const raw = flagString(flags, 'limit');
  if (raw === undefined) return undefined;
  const limit = Number(raw);
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error(`Invalid --limit="${raw}"`);
  }
  return limit;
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

function parseRoleOverrides(
  flags: Record<string, string | true>,
): ProfileRoleOverrides | undefined {
  const overrides: ProfileRoleOverrides = {};
  let hasAny = false;
  for (const role of PROFILE_ROLE_NAMES) {
    const model = flagString(flags, `${role}-model`);
    const thinkingLevel = flagString(flags, `${role}-thinking-level`);
    if (model !== undefined || thinkingLevel !== undefined) {
      overrides[role] = {
        ...(model !== undefined ? { model } : {}),
        ...(thinkingLevel !== undefined ? { thinkingLevel } : {}),
      };
      hasAny = true;
    }
  }
  return hasAny ? overrides : undefined;
}

function loadSubjectsTimed(options?: Parameters<typeof loadSubjects>[0]) {
  return timeSpanSync('load-subjects', {}, () => loadSubjects(options));
}

const READ_ONLY_SUBJECT_COMMANDS = new Set(['status', 'validate-committed']);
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

export interface RunProfilesCliOptions {
  workspace?: ProfileWorkspace;
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
  timingsPath?: string;
  recordTimings?: boolean;
}

export interface RunProfilesCliResult {
  exitCode: number;
}

async function dispatchCommand(
  command: string,
  rest: string[],
  workspace: ProfileWorkspace,
  stdout: (line: string) => void,
  timingsPath: string,
): Promise<number> {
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
      const limit = parsePositiveLimit(flags);
      const result = await workspace.status({
        locale,
        scope: scopeRaw as StatusScope,
        qids: qids.length > 0 ? qids : undefined,
        stages,
        limit,
      });
      stdout(JSON.stringify(result, null, 2));
      return 0;
    }

    case 'prepare': {
      const locale = parseLocale(flags);
      const qids = [...parseQidList(flagString(flags, 'qids')), ...positional];
      if (qids.length === 0) {
        throw new Error('prepare requires --qids=Q1,Q2 or positional QIDs');
      }
      const result = await workspace.prepare({
        qids,
        locale,
        refresh: flags.refresh === true,
      });
      stdout(JSON.stringify({ locale, prepared: result }, null, 2));
      return 0;
    }

    case 'fetch-source': {
      const flagUrl = flagString(flags, 'url');
      const urls =
        positional.length > 0 ? positional : flagUrl ? [flagUrl] : [];
      if (urls.length === 0) {
        throw new Error('fetch-source requires at least one URL');
      }
      if (urls.length === 1 && urls[0] !== undefined) {
        const summary = await workspace.fetchSource(urls[0], {
          refresh: flags.refresh === true,
        });
        stdout(JSON.stringify(summary, null, 2));
        return 0;
      }
      const results = await workspace.fetchSources(urls, {
        refresh: flags.refresh === true,
      });
      stdout(JSON.stringify({ results }, null, 2));
      return results.every((item) => !item.ok) ? 1 : 0;
    }

    case 'find-entity': {
      if (positional.length === 0) {
        throw new Error('find-entity requires one or more search queries');
      }
      const limit = parsePositiveLimit(flags) ?? 5;
      const { matches, noMatch } = workspace.findEntities({
        queries: positional,
        limit,
      });
      const output = noMatch.length > 0 ? { ...matches, noMatch } : matches;
      stdout(JSON.stringify(output, null, 2));
      return 0;
    }

    case 'validate': {
      const qid = positional[0] ?? flagString(flags, 'qid');
      const locale = parseLocale(flags);
      const kind = parseWorkArtifactKind(flags);
      const filePath = flagString(flags, 'file');
      const result = await workspace.validate({ qid, locale, kind, filePath });
      stdout(JSON.stringify(result, null, 2));
      return result.ok ? 0 : 1;
    }

    case 'validate-committed': {
      const result = await workspace.validateCommitted(
        positional.length > 0 ? positional : undefined,
      );
      stdout(JSON.stringify(result, null, 2));
      return result.ok ? 0 : 1;
    }

    case 'apply-patch': {
      const qid = positional[0] ?? flagString(flags, 'qid');
      if (!qid) throw new Error('apply-patch requires <qid>');
      const locale = parseLocale(flags);
      const result = await workspace.applyPatch({
        qid,
        locale,
        polish: flags.polish === true,
      });
      stdout(JSON.stringify(result, null, 2));
      return result.ok ? 0 : 1;
    }

    case 'promote': {
      const qid = positional[0] ?? flagString(flags, 'qid');
      if (!qid) throw new Error('promote requires <qid>');
      const locale = parseLocale(flags);
      const harness = parseHarness(flags);
      const roleOverrides = parseRoleOverrides(flags);
      const result = await workspace.promote({
        qid,
        locale,
        force: flags.force === true,
        humanApproved: flags['human-approved'] === true,
        ...(roleOverrides ? { roleOverrides } : {}),
        harness,
      });
      stdout(JSON.stringify(result, null, 2));
      return 0;
    }

    case 'timing': {
      const [action, stageRaw] = positional;
      const qids = parseQidList(flagString(flags, 'qids'));
      if (action === 'report') {
        const { records, skippedLines } = await readTimings(timingsPath);
        const report = summarizeTimings(
          records,
          {
            qids: qids.length > 0 ? qids : undefined,
            since: flagString(flags, 'since'),
          },
          skippedLines,
        );
        stdout(JSON.stringify({ file: timingsPath, ...report }, null, 2));
        return 0;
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
        appendTimingRecord(
          {
            kind: 'agent',
            phase: action,
            stage: stage.data,
            qid,
            locale,
            at,
            ...(action === 'start' && model ? { model } : {}),
            ...(action === 'start' && thinkingLevel ? { thinkingLevel } : {}),
            ...(action === 'end' && outcome ? { outcome } : {}),
          },
          timingsPath,
        );
      }
      stdout(
        JSON.stringify({ phase: action, stage: stage.data, locale, qids, at }),
      );
      return 0;
    }

    default:
      throw new Error(
        `Unknown command "${command}". Run with --help for usage.`,
      );
  }
}

export async function runProfilesCli(
  argv: string[],
  {
    workspace: injectedWorkspace,
    stdout = console.log,
    stderr = console.error,
    timingsPath = TIMINGS_PATH,
    recordTimings = false,
  }: RunProfilesCliOptions = {},
): Promise<RunProfilesCliResult> {
  const [command, ...rest] = argv;
  if (!command || command === '--help' || command === '-h') {
    stdout(HELP);
    return { exitCode: 0 };
  }

  const workspace =
    injectedWorkspace ??
    createProfileWorkspace({
      subjects: () =>
        loadSubjectsTimed({
          readOnly: READ_ONLY_SUBJECT_COMMANDS.has(command),
        }),
    });

  const timed =
    recordTimings && command !== 'timing' && !command.startsWith('-');
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  if (timed) enableTimings(timingsPath);

  let error: unknown;
  let exitCode = 0;
  try {
    exitCode = await dispatchCommand(
      command,
      rest,
      workspace,
      stdout,
      timingsPath,
    );
  } catch (caught: unknown) {
    error = caught;
    stderr(caught instanceof Error ? caught.message : String(caught));
    exitCode = 1;
  } finally {
    if (timed) {
      const args = parseArgs(rest);
      recordCommand({
        name: command,
        qids: commandQids(command, args),
        locale: commandLocale(command, args),
        startedAt,
        t0,
        error,
        failed: error !== undefined || exitCode !== 0,
      });
      disableTimings();
    }
  }

  return { exitCode };
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const { exitCode } = await runProfilesCli(process.argv.slice(2), {
    recordTimings: true,
  });
  if (exitCode !== 0) process.exitCode = exitCode;
}
