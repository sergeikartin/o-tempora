import { fileURLToPath } from 'node:url';
import {
  type ProfileHarness,
  ProfileHarnessSchema,
  type ProfileLocale,
  ProfileLocaleSchema,
} from './schemas.ts';
import { fetchSource, fetchSources } from './sources.ts';
import { SOURCES_DIR } from './store.ts';
import { findEntities, loadSubjects } from './subjects.ts';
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
  fetch-source <url...> [--refresh]
  find-entity <query...> [--limit=N]
  validate <qid> [--locale=en|ru] [--kind=draft|patch|check|recheck] [--file=<path>]
  validate-committed [file...]
  apply-patch <qid> [--locale=en|ru] [--polish]
  promote <qid> [--locale=en|ru] [--harness=codex|claude|agy] [--<role>-model=<id>] [--<role>-thinking-level=<level>] [--force] [--human-approved]`;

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
        subjects: () => loadSubjects({ readOnly: true }),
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
        subjects: () => loadSubjects(),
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
      const subjects = loadSubjects();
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
        subjects: () => loadSubjects(),
      });
      const result = await workspace.validate({ qid, locale, kind, filePath });
      console.log(JSON.stringify(result, null, 2));
      if (!result.ok) process.exitCode = 1;
      return;
    }

    case 'validate-committed': {
      const workspace = createProfileWorkspace({
        subjects: () => loadSubjects({ readOnly: true }),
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
        subjects: () => loadSubjects(),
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
        subjects: () => loadSubjects(),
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

    default:
      throw new Error(
        `Unknown command "${command}". Run with --help for usage.`,
      );
  }
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
