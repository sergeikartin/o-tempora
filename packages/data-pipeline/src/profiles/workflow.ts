import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { ProfileLane } from '@o-tempora/shared-types';
import {
  type CheckVerdict,
  CURRENT_PROMPT_VERSION,
  checkProfileFreshness,
  committedProfilePath,
  computeEnglishSourceHash,
  computePromptHash,
  findCommittedProfile,
  formatDates,
  formatZodIssues,
  PACKAGE_DIR,
  type ProfileDraft,
  ProfileDraftSchema,
  type ProfileHarness,
  type ProfileLocale,
  type ProfilePatch,
  ProfilePatchSchema,
  type ProfileRoleModel,
  type ProfileRoles,
  type ProfileSubject,
  RAW_PROFILES_DIR,
  readCommittedProfiles,
  readJsonIfExists,
  type StoredProfile,
  StoredProfileSchema,
  SUBJECT_TYPE,
  validateCommittedProfile,
  writeJsonFile,
} from '../profile-model/index.ts';
import {
  type FetchedSourceSummary,
  type FetchSourceBatchItem,
  fetchSource,
  fetchSources,
  readSourceIndex,
  resolveDraftSourcePaths,
  resolveRussianWikipediaUrl,
} from './sources.ts';
import { PROMPTS_DIR, SOURCES_DIR, WORK_DIR, workFile } from './store.ts';
import { timeSpan } from './timing.ts';
import {
  type ValidationResult,
  validateCheck,
  validateDraft,
} from './validate.ts';

export type { FetchedSourceSummary, FetchSourceBatchItem };

export type ProfileStage =
  | 'missing'
  | 'approved'
  | 'stale'
  | 'needs-review'
  | 'awaiting-english';

export type StatusScope = 'legendary' | 'mainstream' | 'all';

export type WorkArtifactKind = 'draft' | 'patch' | 'check' | 'recheck';

export const PROFILE_ROLE_NAMES = [
  'writer',
  'translator',
  'checker',
  'revisor',
  'polisher',
  'rechecker',
] as const;

export type ProfileRoleName = (typeof PROFILE_ROLE_NAMES)[number];

export interface ProfileRoleOverride {
  model?: string;
  thinkingLevel?: string;
}

export type ProfileRoleOverrides = Partial<
  Record<ProfileRoleName, ProfileRoleOverride>
>;

export interface StatusEntry {
  qid: string;
  slug: string;
  name: string;
  lane: ProfileLane;
  detailLevel: 1 | 2 | 3 | 4;
  fameScore: number;
  dates: string;
  stage: ProfileStage;
  hasDraft?: true;
  reason?: string;
}

export interface StatusResult {
  locale: ProfileLocale;
  total: number;
  counts: Record<ProfileStage, number>;
  items: StatusEntry[];
}

export interface StatusOptions {
  locale: ProfileLocale;
  scope?: StatusScope;
  qids?: readonly string[];
  stages?: readonly ProfileStage[];
  limit?: number;
}

export interface PrepareOptions {
  qids: readonly string[];
  locale: ProfileLocale;
  refresh?: boolean;
  fetchImpl?: typeof fetch;
}

export interface PreparedProfile {
  qid: string;
  briefPath: string;
  wikipediaPath?: string;
}

export interface FetchWorkspaceSourceOptions {
  refresh?: boolean;
  fetchImpl?: typeof fetch;
}

export interface EntityMatch {
  qid: string;
  slug: string;
  name: string;
  lane: ProfileLane;
  dates: string;
  detailLevel: 1 | 2 | 3 | 4;
  tagline?: string;
}

export interface FindEntitiesOptions {
  queries: readonly string[];
  limit?: number;
}

export interface FindEntitiesResult {
  matches: Record<string, EntityMatch[]>;
  noMatch: string[];
}

export interface ValidateWorkOptions {
  qid?: string;
  locale: ProfileLocale;
  kind?: WorkArtifactKind;
  filePath?: string;
}

export interface ValidateWorkResult {
  ok: boolean;
  kind: WorkArtifactKind;
  filePath: string;
  qid?: string;
  locale?: ProfileLocale;
  sources?: ReturnType<typeof resolveDraftSourcePaths>;
  issues: string[];
}

export interface ApplyWorkPatchOptions {
  qid: string;
  locale: ProfileLocale;
  polish?: boolean;
}

export type ApplyWorkPatchResult =
  | {
      ok: true;
      qid: string;
      locale: ProfileLocale;
      patchedPaths: string[];
      draftPath: string;
    }
  | {
      ok: false;
      qid: string;
      locale: ProfileLocale;
      patchedPaths: string[];
      issues: string[];
    };

export interface PromoteOptions {
  qid: string;
  locale: ProfileLocale;
  force?: boolean;
  humanApproved?: boolean;
  roleOverrides?: ProfileRoleOverrides;
  harness?: ProfileHarness;
}

export interface PromoteResult {
  filePath: string;
  qid: string;
  locale: ProfileLocale;
}

export interface ValidateCommittedResult {
  ok: boolean;
  checked: number;
  issues: string[];
}

export interface ProfileWorkspaceConfig {
  subjects: readonly ProfileSubject[] | (() => readonly ProfileSubject[]);
  rawProfilesDir?: string;
  workDir?: string;
  sourcesDir?: string;
  promptsDir?: string;
  fetchImpl?: typeof fetch;
}

export interface ProfileWorkspace {
  status(options: StatusOptions): Promise<StatusResult>;
  prepare(options: PrepareOptions): Promise<PreparedProfile[]>;
  fetchSource(
    url: string,
    options?: FetchWorkspaceSourceOptions,
  ): Promise<FetchedSourceSummary>;
  fetchSources(
    urls: readonly string[],
    options?: FetchWorkspaceSourceOptions,
  ): Promise<FetchSourceBatchItem[]>;
  findEntities(options: FindEntitiesOptions): FindEntitiesResult;
  validate(options: ValidateWorkOptions): Promise<ValidateWorkResult>;
  validateCommitted(
    filePaths?: readonly string[],
  ): Promise<ValidateCommittedResult>;
  applyPatch(options: ApplyWorkPatchOptions): Promise<ApplyWorkPatchResult>;
  promote(options: PromoteOptions): Promise<PromoteResult>;
}

const LOCALE_PROMPT_FILES: Record<ProfileLocale, readonly [string, string]> = {
  en: ['profile-writer.md', 'profile-checker.md'],
  ru: ['profile-translator.md', 'profile-translation-checker.md'],
};

export async function computeLocalePromptHash(
  locale: ProfileLocale,
  promptsDir = PROMPTS_DIR,
): Promise<string> {
  const files = LOCALE_PROMPT_FILES[locale];
  const texts = await Promise.all(
    files.map((fileName) => readFile(path.join(promptsDir, fileName), 'utf8')),
  );
  return computePromptHash(texts);
}

const GENERIC_MODEL_ALIASES = new Set([
  'inherit',
  'flash_lite',
  'flash',
  'pro',
  'opus',
  'sonnet',
  'haiku',
  'gemini',
  'claude',
  'gpt',
]);

const OPTIONAL_HUMAN_ROLES = [
  'checker',
  'revisor',
  'polisher',
  'rechecker',
] as const;

function firstNonEmpty(...values: (string | undefined)[]): string | undefined {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed) return trimmed;
  }
  return undefined;
}

function assertExactModelId(model: string, field: string): void {
  if (GENERIC_MODEL_ALIASES.has(model.trim().toLowerCase())) {
    throw new Error(
      `Invalid ${field} "${model}": pass an exact model ID (not a tier alias like "pro" or "opus").`,
    );
  }
}

function resolveRequiredRole({
  role,
  qid,
  locale,
  model,
  thinkingLevel,
  fileHint,
}: {
  role: ProfileRoleName;
  qid: string;
  locale: ProfileLocale;
  model?: string;
  thinkingLevel?: string;
  fileHint: string;
}): ProfileRoleModel {
  const trimmedModel = model?.trim();
  const modelField = `${role}Model`;
  const thinkingField = `${role}ThinkingLevel`;
  if (!trimmedModel) {
    throw new Error(
      `Missing ${modelField} for ${qid} (${locale}): pass --${role}-model=<model> (or set ${fileHint})`,
    );
  }
  assertExactModelId(trimmedModel, modelField);
  const trimmedThinking = thinkingLevel?.trim();
  if (!trimmedThinking) {
    throw new Error(
      `Missing ${thinkingField} for ${qid} (${locale}): pass --${role}-thinking-level=<level> (or set ${fileHint})`,
    );
  }
  return { model: trimmedModel, thinkingLevel: trimmedThinking };
}

function resolveOptionalRole(
  role: ProfileRoleName,
  override?: ProfileRoleOverride,
): ProfileRoleModel | undefined {
  const trimmedModel = override?.model?.trim();
  const trimmedThinking = override?.thinkingLevel?.trim();
  if (!trimmedModel && !trimmedThinking) return undefined;
  if (!trimmedModel) {
    throw new Error(
      `Missing ${role}Model: pass --${role}-model=<model> alongside --${role}-thinking-level`,
    );
  }
  assertExactModelId(trimmedModel, `${role}Model`);
  if (!trimmedThinking) {
    throw new Error(
      `Missing ${role}ThinkingLevel: pass --${role}-thinking-level=<level> alongside --${role}-model`,
    );
  }
  return { model: trimmedModel, thinkingLevel: trimmedThinking };
}

function workArtifactFileName(
  locale: ProfileLocale,
  kind: WorkArtifactKind,
): string {
  switch (kind) {
    case 'draft':
      return `${locale}.draft.json`;
    case 'patch':
      return `${locale}.patch.json`;
    case 'recheck':
      return `${locale}.recheck.json`;
    case 'check':
      return `${locale}.check.json`;
  }
}

function parsePatch(raw: unknown): ValidationResult<ProfilePatch> {
  const parsed = ProfilePatchSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, issues: formatZodIssues(parsed.error) };
  }
  return { ok: true, issues: [], data: parsed.data };
}

// Normalizes a blocker path such as `keyMoments[0].text` or `interestingFacts.1.sourceUrl`
// to its patchable slot (`overview`, `keyMoments.0`, `interestingFacts.1`, `connections.2`).
function normalizePatchTarget(rawPath: string): string | undefined {
  const cleaned = rawPath
    .trim()
    .replace(/\[(\d+)\]/g, '.$1')
    .replace(/^\.+/, '');
  if (cleaned === 'overview' || cleaned.startsWith('overview.')) {
    return 'overview';
  }
  const match =
    /^(keyMoments|interestingFacts|connections)\.(\d+)(?:\.|$)/.exec(cleaned);
  if (match?.[1] && match[2]) {
    return `${match[1]}.${match[2]}`;
  }
  // Allow section-level blockers like "connections" to cover any index in that section.
  if (
    cleaned === 'keyMoments' ||
    cleaned === 'interestingFacts' ||
    cleaned === 'connections'
  ) {
    return cleaned;
  }
  return undefined;
}

function isTargetAllowed(
  target: string,
  allowedTargets: ReadonlySet<string>,
): boolean {
  if (allowedTargets.has(target)) return true;
  const section = target.split('.')[0];
  return section !== undefined && allowedTargets.has(section);
}

type ApplyProfilePatchOptions =
  | { mode: 'revise'; check: CheckVerdict }
  | { mode: 'polish' };

// Applies a field-only patch to a Profile draft:
// - `revise` mode restricts edits strictly to paths flagged in `check.blockers`.
// - `polish` mode (checker's language-only polish) applies without a `revise`
//   verdict and rejects `null` drops so no checked item disappears (and Russian
//   array lengths stay aligned with English).
function applyProfilePatch(
  draft: ProfileDraft,
  patch: ProfilePatch,
  options: ApplyProfilePatchOptions,
): { draft: ProfileDraft; patchedPaths: string[] } {
  const isPolish = options.mode === 'polish';
  let allowedTargets: Set<string> | undefined;

  if (!isPolish) {
    const { check } = options;
    if (check.verdict !== 'revise' || check.blockers.length === 0) {
      throw new Error(
        `Cannot apply patch when check verdict is "${check.verdict}" with ${check.blockers.length} blockers`,
      );
    }
    allowedTargets = new Set<string>();
    for (const blocker of check.blockers) {
      const normalized = normalizePatchTarget(blocker.path);
      if (normalized) allowedTargets.add(normalized);
    }
  }

  const touchedPaths: string[] = [];
  const disallowed: string[] = [];

  if (patch.overview !== undefined) {
    touchedPaths.push('overview');
    if (allowedTargets && !isTargetAllowed('overview', allowedTargets)) {
      disallowed.push('overview');
    }
  }

  const next: ProfileDraft = {
    ...draft,
    ...(patch.overview !== undefined ? { overview: patch.overview } : {}),
    keyMoments: [...draft.keyMoments],
    interestingFacts: [...draft.interestingFacts],
    connections: [...draft.connections],
  };

  function applySection<T>(
    section: 'keyMoments' | 'interestingFacts' | 'connections',
    entries: Record<string, T | null> | undefined,
    items: T[],
  ): T[] {
    if (!entries) return items;
    const dropIndices = new Set<number>();
    const updated = [...items];

    for (const [key, value] of Object.entries(entries)) {
      const index = Number(key);
      const target = `${section}.${index}`;
      touchedPaths.push(target);
      if (allowedTargets && !isTargetAllowed(target, allowedTargets)) {
        disallowed.push(target);
        continue;
      }
      if (!Number.isInteger(index) || index < 0 || index >= updated.length) {
        throw new Error(
          `Patch index out of range: ${target} (draft has ${updated.length} items)`,
        );
      }
      if (value === null) {
        if (isPolish) {
          throw new Error(`Polish patch cannot drop array item: ${target}`);
        }
        dropIndices.add(index);
      } else {
        updated[index] = value;
      }
    }

    return dropIndices.size > 0
      ? updated.filter((_, index) => !dropIndices.has(index))
      : updated;
  }

  next.keyMoments = applySection(
    'keyMoments',
    patch.keyMoments,
    next.keyMoments,
  );
  next.interestingFacts = applySection(
    'interestingFacts',
    patch.interestingFacts,
    next.interestingFacts,
  );
  next.connections = applySection(
    'connections',
    patch.connections,
    next.connections,
  );

  if (allowedTargets && disallowed.length > 0) {
    throw new Error(
      `Patch modifies unflagged path(s): ${disallowed.join(', ')}. Allowed blocker paths: ${[...allowedTargets].sort().join(', ')}`,
    );
  }

  return { draft: next, patchedPaths: touchedPaths.sort() };
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function extractWikiTitle(query: string): string | undefined {
  try {
    const url = new URL(query);
    if (
      url.hostname.endsWith('wikipedia.org') &&
      url.pathname.startsWith('/wiki/')
    ) {
      return decodeURIComponent(url.pathname.slice('/wiki/'.length));
    }
  } catch {}
  return undefined;
}

function searchEntities(
  subjects: readonly ProfileSubject[],
  query: string,
  limit = 5,
): EntityMatch[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const wikiTitle = extractWikiTitle(trimmed);
  const needle = normalizeSearch(wikiTitle ?? trimmed);
  if (!needle) return [];

  const scored: { subject: ProfileSubject; rank: number }[] = [];
  for (const subject of subjects) {
    const qidNorm = subject.qid.toLowerCase();
    const nameNorm = normalizeSearch(subject.name);
    const slugNorm = normalizeSearch(subject.slug);
    const ruNorm = subject.ru?.name ? normalizeSearch(subject.ru.name) : '';
    const wikiNorm = normalizeSearch(
      extractWikiTitle(subject.wikipediaUrl) ?? '',
    );
    const taglineNorm = subject.tagline ? normalizeSearch(subject.tagline) : '';

    let rank = 0;
    if (
      qidNorm === needle ||
      nameNorm === needle ||
      slugNorm === needle ||
      wikiNorm === needle ||
      ruNorm === needle
    ) {
      rank = 4;
    } else if (
      nameNorm.startsWith(needle) ||
      slugNorm.startsWith(needle) ||
      ruNorm.startsWith(needle)
    ) {
      rank = 3;
    } else if (
      nameNorm.includes(needle) ||
      slugNorm.includes(needle) ||
      wikiNorm.includes(needle) ||
      ruNorm.includes(needle)
    ) {
      rank = 2;
    } else if (taglineNorm.includes(needle)) {
      rank = 1;
    }

    if (rank > 0) scored.push({ subject, rank });
  }

  scored.sort(
    (a, b) => b.rank - a.rank || b.subject.fameScore - a.subject.fameScore,
  );

  return scored.slice(0, limit).map(({ subject }) => ({
    qid: subject.qid,
    slug: subject.slug,
    name: subject.name,
    lane: subject.lane,
    dates: formatDates(subject.dateSpan),
    detailLevel: subject.detailLevel,
    ...(subject.tagline ? { tagline: subject.tagline } : {}),
  }));
}

interface WorkState {
  qid: string;
  locale: ProfileLocale;
  draftPath: string;
  patchPath: string;
  checkPath: string;
  recheckPath: string;
  patchFileName: string;
  checkFileName: string;
  recheckFileName: string;
  draftRaw: unknown;
  patchRaw: unknown;
  checkRaw: unknown;
  recheckRaw: unknown;
  patch?: ValidationResult<ProfilePatch>;
  check?: ValidationResult<CheckVerdict>;
  recheck?: ValidationResult<CheckVerdict>;
}

function deriveWorkReviewState(work: WorkState): {
  hasDraft: boolean;
  needsReviewReason?: string;
} {
  const hasDraft = work.draftRaw !== undefined;
  if (work.recheck?.ok && work.recheck.data) {
    if (work.recheck.data.verdict === 'pass') return { hasDraft };
    return {
      hasDraft,
      needsReviewReason:
        work.recheck.data.blockers[0]?.issue ??
        `recheck verdict: ${work.recheck.data.verdict}`,
    };
  }
  if (work.check?.ok && work.check.data && work.check.data.verdict !== 'pass') {
    return {
      hasDraft,
      needsReviewReason:
        work.check.data.blockers[0]?.issue ??
        `check verdict: ${work.check.data.verdict}`,
    };
  }
  return { hasDraft };
}

function resolveRevisionVerdict(work: WorkState): CheckVerdict {
  const latest = work.recheck ?? work.check;
  if (!latest) {
    throw new Error(`Missing check: ${work.checkPath}`);
  }
  if (!latest.ok || !latest.data) {
    throw new Error(`Invalid check verdict: ${latest.issues.join('; ')}`);
  }
  return latest.data;
}

function resolvePromotionApproval(work: WorkState): {
  directPolish: boolean;
  recheckData?: CheckVerdict;
} {
  const patchExists = work.patchRaw !== undefined;
  const initialCheckData = work.check?.ok ? work.check.data : undefined;

  let verdictFileName: string;
  let chosen: ValidationResult<CheckVerdict> | undefined;
  let directPolish = false;

  if (work.recheckRaw !== undefined) {
    verdictFileName = work.recheckFileName;
    chosen = work.recheck;
  } else if (patchExists) {
    // A patch next to a passing `check.json` is a direct language polish applied by the
    // checker (`apply-patch --polish`). A patch after a `revise` verdict still requires
    // an independent `recheck.json`.
    directPolish = initialCheckData?.verdict === 'pass';
    if (!directPolish) {
      throw new Error(
        `Missing checker verdict: ${work.recheckFileName} (or pass --human-approved after manual review)`,
      );
    }
    verdictFileName = work.checkFileName;
    chosen = work.check;
  } else {
    verdictFileName = work.checkFileName;
    chosen = work.check;
  }

  if (!chosen) {
    throw new Error(
      `Missing checker verdict: ${verdictFileName} (or pass --human-approved after manual review)`,
    );
  }
  if (!chosen.ok || !chosen.data) {
    throw new Error(
      `Invalid checker verdict (${verdictFileName}): ${chosen.issues.join('; ')}`,
    );
  }
  if (chosen.data.verdict !== 'pass') {
    throw new Error(
      `Cannot promote ${work.qid} (${work.locale}): latest verdict is "${chosen.data.verdict}" (${chosen.data.blockers.length} blocker(s))`,
    );
  }
  return {
    directPolish,
    ...(work.recheckRaw !== undefined ? { recheckData: chosen.data } : {}),
  };
}

export function createProfileWorkspace({
  subjects: subjectsInput,
  rawProfilesDir = RAW_PROFILES_DIR,
  workDir = WORK_DIR,
  sourcesDir = SOURCES_DIR,
  promptsDir = PROMPTS_DIR,
  fetchImpl: defaultFetchImpl = fetch,
}: ProfileWorkspaceConfig): ProfileWorkspace {
  let cachedSubjects: readonly ProfileSubject[] | undefined;
  let cachedByQid: Map<string, ProfileSubject> | undefined;

  function getSubjects(): readonly ProfileSubject[] {
    if (!cachedSubjects) {
      cachedSubjects =
        typeof subjectsInput === 'function' ? subjectsInput() : subjectsInput;
    }
    return cachedSubjects;
  }

  function getSubjectByQid(): Map<string, ProfileSubject> {
    if (!cachedByQid) {
      cachedByQid = new Map(
        getSubjects().map((subject) => [subject.qid, subject]),
      );
    }
    return cachedByQid;
  }

  async function loadWorkState(
    qid: string,
    locale: ProfileLocale,
  ): Promise<WorkState> {
    const patchFileName = workArtifactFileName(locale, 'patch');
    const checkFileName = workArtifactFileName(locale, 'check');
    const recheckFileName = workArtifactFileName(locale, 'recheck');
    const draftPath = workFile(
      qid,
      workArtifactFileName(locale, 'draft'),
      workDir,
    );
    const patchPath = workFile(qid, patchFileName, workDir);
    const checkPath = workFile(qid, checkFileName, workDir);
    const recheckPath = workFile(qid, recheckFileName, workDir);

    const [draftRaw, patchRaw, checkRaw, recheckRaw] = await Promise.all([
      readJsonIfExists(draftPath),
      readJsonIfExists(patchPath),
      readJsonIfExists(checkPath),
      readJsonIfExists(recheckPath),
    ]);

    return {
      qid,
      locale,
      draftPath,
      patchPath,
      checkPath,
      recheckPath,
      patchFileName,
      checkFileName,
      recheckFileName,
      draftRaw,
      patchRaw,
      checkRaw,
      recheckRaw,
      ...(patchRaw !== undefined ? { patch: parsePatch(patchRaw) } : {}),
      ...(checkRaw !== undefined
        ? { check: validateCheck(checkRaw, { qid, locale }) }
        : {}),
      ...(recheckRaw !== undefined
        ? { recheck: validateCheck(recheckRaw, { qid, locale }) }
        : {}),
    };
  }

  async function status({
    locale,
    scope = 'mainstream',
    qids,
    stages,
    limit,
  }: StatusOptions): Promise<StatusResult> {
    const subjects = getSubjects();
    const byQid = getSubjectByQid();
    const committed = await readCommittedProfiles(rawProfilesDir);
    const enByQid = new Map<string, StoredProfile>();
    const ruByQid = new Map<string, StoredProfile>();
    for (const record of committed) {
      if (record.profile.meta.locale === 'en') {
        enByQid.set(record.profile.meta.qid, record.profile);
      } else {
        ruByQid.set(record.profile.meta.qid, record.profile);
      }
    }

    let selected: ProfileSubject[];
    if (qids && qids.length > 0) {
      selected = qids.map((qid) => {
        const found = byQid.get(qid);
        if (!found) throw new Error(`Unknown dataset QID: ${qid}`);
        return found;
      });
    } else {
      const maxLevel =
        scope === 'legendary' ? 1 : scope === 'mainstream' ? 2 : 4;
      selected = subjects
        .filter((subject) => subject.detailLevel <= maxLevel)
        .sort(
          (a, b) => a.detailLevel - b.detailLevel || b.fameScore - a.fameScore,
        );
    }

    const stageFilter =
      stages && stages.length > 0 ? new Set(stages) : undefined;
    const includeAwaitingEnglish =
      (qids && qids.length > 0) ||
      stageFilter?.has('awaiting-english') === true;

    const items: StatusEntry[] = [];
    for (const subject of selected) {
      const dates = formatDates(subject.dateSpan);
      const en = enByQid.get(subject.qid);
      const enFreshness = en ? checkProfileFreshness(en, dates) : undefined;
      const enCurrent = enFreshness?.fresh === true;

      let stage: ProfileStage;
      let reason: string | undefined;
      let hasDraft = false;

      if (locale === 'en') {
        if (en && enFreshness) {
          if (enFreshness.fresh) {
            stage = 'approved';
          } else {
            stage = 'stale';
            reason = enFreshness.reason;
          }
        } else {
          const work = deriveWorkReviewState(
            await loadWorkState(subject.qid, 'en'),
          );
          hasDraft = work.hasDraft;
          if (work.needsReviewReason) {
            stage = 'needs-review';
            reason = work.needsReviewReason;
          } else {
            stage = 'missing';
          }
        }
      } else {
        if (!enCurrent) {
          if (!includeAwaitingEnglish) continue;
          stage = 'awaiting-english';
          reason = en
            ? 'English Profile is stale'
            : 'No approved English Profile';
        } else {
          const ru = ruByQid.get(subject.qid);
          if (ru) {
            const ruFreshness = checkProfileFreshness(ru, dates, en);
            if (ruFreshness.fresh) {
              stage = 'approved';
            } else {
              stage = 'stale';
              reason = ruFreshness.reason;
            }
          } else {
            const work = deriveWorkReviewState(
              await loadWorkState(subject.qid, 'ru'),
            );
            hasDraft = work.hasDraft;
            if (work.needsReviewReason) {
              stage = 'needs-review';
              reason = work.needsReviewReason;
            } else {
              stage = 'missing';
            }
          }
        }
      }

      if (stageFilter && !stageFilter.has(stage)) continue;
      items.push({
        qid: subject.qid,
        slug: subject.slug,
        name: subject.name,
        lane: subject.lane,
        detailLevel: subject.detailLevel,
        fameScore: subject.fameScore,
        dates,
        stage,
        ...(hasDraft ? { hasDraft: true } : {}),
        ...(reason ? { reason } : {}),
      });
    }

    const limited = limit !== undefined ? items.slice(0, limit) : items;
    const counts: Record<ProfileStage, number> = {
      missing: 0,
      approved: 0,
      stale: 0,
      'needs-review': 0,
      'awaiting-english': 0,
    };
    for (const item of limited) counts[item.stage] += 1;

    return {
      locale,
      total: limited.length,
      counts,
      items: limited,
    };
  }

  async function prepare({
    qids,
    locale,
    refresh = false,
    fetchImpl = defaultFetchImpl,
  }: PrepareOptions): Promise<PreparedProfile[]> {
    const byQid = getSubjectByQid();
    const committed =
      locale === 'ru' ? await readCommittedProfiles(rawProfilesDir) : [];
    const enByQid = new Map(
      committed
        .filter((record) => record.profile.meta.locale === 'en')
        .map((record) => [record.profile.meta.qid, record.profile]),
    );

    const prepared: PreparedProfile[] = [];

    for (const qid of qids) {
      const subject = byQid.get(qid);
      if (!subject) throw new Error(`Unknown dataset QID: ${qid}`);
      const dates = formatDates(subject.dateSpan);

      if (locale === 'en') {
        const wiki = await fetchSource(subject.wikipediaUrl, {
          sourcesDir,
          refresh,
          fetchImpl,
        });
        const briefPath = workFile(qid, 'en.brief.json', workDir);
        await writeJsonFile(briefPath, {
          qid: subject.qid,
          type: SUBJECT_TYPE[subject.lane],
          lane: subject.lane,
          ...(subject.categoryGroup
            ? { categoryGroup: subject.categoryGroup }
            : {}),
          slug: subject.slug,
          name: subject.name,
          ...(subject.tagline ? { tagline: subject.tagline } : {}),
          dates,
          wikipediaUrl: subject.wikipediaUrl,
          wikipediaSource: {
            finalUrl: wiki.finalUrl,
            title: wiki.title,
            path: wiki.path,
            lineCount: wiki.lineCount,
            headings: wiki.headings,
          },
          draftPath: workFile(qid, 'en.draft.json', workDir),
        });
        prepared.push({ qid, briefPath, wikipediaPath: wiki.path });
      } else {
        const english = enByQid.get(qid);
        if (!english) {
          throw new Error(
            `Cannot prepare Russian translation for ${qid}: no committed English Profile`,
          );
        }
        const sourceHash = computeEnglishSourceHash(english);
        let russianWikipedia:
          | {
              url: string;
              finalUrl: string;
              title: string;
              path: string;
              lineCount: number;
              headings: { level: number; heading: string; line: number }[];
            }
          | undefined;
        try {
          const ruUrl = await timeSpan('wikidata.ru-sitelink', { qid }, () =>
            resolveRussianWikipediaUrl(qid, fetchImpl),
          );
          if (ruUrl) {
            const wiki = await fetchSource(ruUrl, {
              sourcesDir,
              refresh,
              fetchImpl,
            });
            russianWikipedia = {
              url: ruUrl,
              finalUrl: wiki.finalUrl,
              title: wiki.title,
              path: wiki.path,
              lineCount: wiki.lineCount,
              headings: wiki.headings,
            };
          }
        } catch {
          // Russian Wikipedia is helpful context, not a hard blocker for translation.
        }

        const connectionNamesRu = Object.fromEntries(
          english.connections.map((conn) => {
            const target = byQid.get(conn.qid);
            return [conn.qid, target?.ru?.name ?? target?.name ?? conn.qid];
          }),
        );

        const briefPath = workFile(qid, 'ru.brief.json', workDir);
        await writeJsonFile(briefPath, {
          qid: subject.qid,
          lane: subject.lane,
          slug: subject.slug,
          nameEn: subject.name,
          nameRu: subject.ru?.name ?? subject.name,
          ...(subject.ru?.tagline ? { taglineRu: subject.ru.tagline } : {}),
          dates,
          sourceHash,
          connectionNamesRu,
          englishProfile: {
            overview: english.overview,
            keyMoments: english.keyMoments.map(
              ({ date, title, text, sourceUrl }) => ({
                date,
                title,
                text,
                ...(sourceUrl ? { sourceUrl } : {}),
              }),
            ),
            interestingFacts: english.interestingFacts,
            connections: english.connections,
          },
          ...(russianWikipedia ? { russianWikipedia } : {}),
          draftPath: workFile(qid, 'ru.draft.json', workDir),
        });
        prepared.push({
          qid,
          briefPath,
          ...(russianWikipedia ? { wikipediaPath: russianWikipedia.path } : {}),
        });
      }
    }

    return prepared;
  }

  function fetchWorkspaceSource(
    url: string,
    {
      refresh = false,
      fetchImpl = defaultFetchImpl,
    }: FetchWorkspaceSourceOptions = {},
  ): Promise<FetchedSourceSummary> {
    return fetchSource(url, { sourcesDir, refresh, fetchImpl });
  }

  function fetchWorkspaceSources(
    urls: readonly string[],
    {
      refresh = false,
      fetchImpl = defaultFetchImpl,
    }: FetchWorkspaceSourceOptions = {},
  ): Promise<FetchSourceBatchItem[]> {
    return fetchSources(urls, { sourcesDir, refresh, fetchImpl });
  }

  function findEntities({
    queries,
    limit = 5,
  }: FindEntitiesOptions): FindEntitiesResult {
    const subjects = getSubjects();
    const matches: Record<string, EntityMatch[]> = {};
    const noMatch: string[] = [];
    for (const query of queries) {
      const hits = searchEntities(subjects, query, limit);
      if (hits.length > 0) {
        matches[query] = hits;
      } else {
        noMatch.push(query);
      }
    }
    return { matches, noMatch };
  }

  async function validate({
    qid,
    locale,
    kind = 'draft',
    filePath: explicitFilePath,
  }: ValidateWorkOptions): Promise<ValidateWorkResult> {
    if (!qid && !explicitFilePath) {
      throw new Error('validate requires <qid> or --file=<path>');
    }
    const filePath =
      explicitFilePath ??
      workFile(qid as string, workArtifactFileName(locale, kind), workDir);

    const raw = await readJsonIfExists(filePath);
    if (raw === undefined) {
      throw new Error(`File not found: ${filePath}`);
    }

    if (kind === 'patch') {
      const result = parsePatch(raw);
      return { ok: result.ok, kind, filePath, issues: result.issues };
    }

    if (kind === 'check' || kind === 'recheck') {
      const result = validateCheck(raw, qid ? { qid, locale } : undefined);
      return { ok: result.ok, kind, filePath, issues: result.issues };
    }

    const byQid = getSubjectByQid();
    const targetQid =
      qid ??
      (raw &&
      typeof raw === 'object' &&
      'qid' in raw &&
      typeof raw.qid === 'string'
        ? raw.qid
        : undefined);
    const subject = targetQid ? byQid.get(targetQid) : undefined;
    if (!subject) {
      throw new Error(`Unknown dataset QID: ${targetQid ?? '(missing)'}`);
    }

    const sourceIndex =
      locale === 'en' ? await readSourceIndex(sourcesDir) : undefined;
    const englishProfile =
      locale === 'ru'
        ? (await findCommittedProfile(subject.qid, 'en', rawProfilesDir))
            ?.profile
        : undefined;

    const result = validateDraft(raw, {
      locale,
      subject,
      subjectByQid: byQid,
      sourceIndex,
      englishProfile,
    });
    const sources = sourceIndex
      ? resolveDraftSourcePaths(raw, sourceIndex, sourcesDir)
      : undefined;

    return {
      ok: result.ok,
      kind,
      qid: subject.qid,
      locale,
      filePath,
      ...(sources ? { sources } : {}),
      issues: result.issues,
    };
  }

  async function applyPatch({
    qid,
    locale,
    polish = false,
  }: ApplyWorkPatchOptions): Promise<ApplyWorkPatchResult> {
    const work = await loadWorkState(qid, locale);
    if (work.draftRaw === undefined) {
      throw new Error(`Missing draft: ${work.draftPath}`);
    }
    const revisionVerdict = polish ? undefined : resolveRevisionVerdict(work);
    if (work.patchRaw === undefined) {
      throw new Error(`Missing patch: ${work.patchPath}`);
    }
    if (!work.patch?.ok || !work.patch.data) {
      throw new Error(
        `Invalid patch: ${work.patch?.issues.join('; ') ?? 'invalid patch'}`,
      );
    }

    const byQid = getSubjectByQid();
    const subject = byQid.get(qid);
    if (!subject) throw new Error(`Unknown dataset QID: ${qid}`);

    const initialDraft = ProfileDraftSchema.safeParse(work.draftRaw);
    if (!initialDraft.success) {
      throw new Error(
        `Invalid base draft: ${formatZodIssues(initialDraft.error).join('; ')}`,
      );
    }

    const { draft: merged, patchedPaths } = revisionVerdict
      ? applyProfilePatch(initialDraft.data, work.patch.data, {
          mode: 'revise',
          check: revisionVerdict,
        })
      : applyProfilePatch(initialDraft.data, work.patch.data, {
          mode: 'polish',
        });

    const sourceIndex =
      locale === 'en' ? await readSourceIndex(sourcesDir) : undefined;
    const englishProfile =
      locale === 'ru'
        ? (await findCommittedProfile(qid, 'en', rawProfilesDir))?.profile
        : undefined;

    const postValidation = validateDraft(merged, {
      locale,
      subject,
      subjectByQid: byQid,
      sourceIndex,
      englishProfile,
    });
    if (!postValidation.ok) {
      return {
        ok: false,
        qid,
        locale,
        patchedPaths,
        issues: postValidation.issues,
      };
    }

    await writeJsonFile(work.draftPath, merged);
    return {
      ok: true,
      qid,
      locale,
      patchedPaths,
      draftPath: work.draftPath,
    };
  }

  async function promote({
    qid,
    locale,
    force = false,
    humanApproved = false,
    roleOverrides,
    harness,
  }: PromoteOptions): Promise<PromoteResult> {
    const byQid = getSubjectByQid();
    const subject = byQid.get(qid);
    if (!subject) throw new Error(`Unknown dataset QID: ${qid}`);

    const existing = await findCommittedProfile(qid, locale, rawProfilesDir);
    if (existing && !force) {
      throw new Error(
        `Committed Profile already exists at ${existing.fileName}. Pass --force to overwrite.`,
      );
    }

    const [englishRecord, work] = await Promise.all([
      locale === 'ru'
        ? findCommittedProfile(qid, 'en', rawProfilesDir)
        : Promise.resolve(undefined),
      loadWorkState(qid, locale),
    ]);
    const englishProfile = englishRecord?.profile;

    if (work.draftRaw === undefined) {
      throw new Error(`Missing draft file: ${work.draftPath}`);
    }

    const sourceIndex =
      locale === 'en' ? await readSourceIndex(sourcesDir) : undefined;
    const draftValidation = validateDraft(work.draftRaw, {
      locale,
      subject,
      subjectByQid: byQid,
      sourceIndex,
      englishProfile,
    });
    if (!draftValidation.ok || !draftValidation.data) {
      throw new Error(
        `Draft failed validation:\n- ${draftValidation.issues.join('\n- ')}`,
      );
    }

    const patchExists = work.patchRaw !== undefined;
    const patchData = work.patch?.ok ? work.patch.data : undefined;
    const initialCheckData = work.check?.ok ? work.check.data : undefined;
    const { directPolish, recheckData } = humanApproved
      ? { directPolish: false, recheckData: undefined }
      : resolvePromotionApproval(work);

    const draft = draftValidation.data;
    const roles: ProfileRoles = {};

    if (locale === 'en') {
      roles.writer = resolveRequiredRole({
        role: 'writer',
        qid,
        locale,
        model: firstNonEmpty(roleOverrides?.writer?.model, draft.writerModel),
        thinkingLevel: firstNonEmpty(
          roleOverrides?.writer?.thinkingLevel,
          draft.writerThinkingLevel,
        ),
        fileHint: `writerModel/writerThinkingLevel in ${locale}.draft.json`,
      });
    } else {
      roles.translator = resolveRequiredRole({
        role: 'translator',
        qid,
        locale,
        model: firstNonEmpty(
          roleOverrides?.translator?.model,
          roleOverrides?.writer?.model,
          draft.translatorModel,
          draft.writerModel,
        ),
        thinkingLevel: firstNonEmpty(
          roleOverrides?.translator?.thinkingLevel,
          roleOverrides?.writer?.thinkingLevel,
          draft.translatorThinkingLevel,
          draft.writerThinkingLevel,
        ),
        fileHint: `translatorModel/translatorThinkingLevel in ${locale}.draft.json`,
      });
    }

    if (!humanApproved) {
      roles.checker = resolveRequiredRole({
        role: 'checker',
        qid,
        locale,
        model: firstNonEmpty(
          roleOverrides?.checker?.model,
          initialCheckData?.checkerModel,
        ),
        thinkingLevel: firstNonEmpty(
          roleOverrides?.checker?.thinkingLevel,
          initialCheckData?.checkerThinkingLevel,
        ),
        fileHint: `checkerModel/checkerThinkingLevel in ${work.checkFileName}`,
      });

      if (directPolish) {
        const resolvedPolisherModel =
          firstNonEmpty(
            roleOverrides?.polisher?.model,
            roleOverrides?.revisor?.model,
            patchData?.revisorModel,
            roles.checker.model,
          ) ?? roles.checker.model;
        assertExactModelId(resolvedPolisherModel, 'polisherModel');
        const resolvedPolisherThinking =
          firstNonEmpty(
            roleOverrides?.polisher?.thinkingLevel,
            roleOverrides?.revisor?.thinkingLevel,
            patchData?.revisorThinkingLevel,
            roles.checker.thinkingLevel,
          ) ?? roles.checker.thinkingLevel;
        roles.polisher = {
          model: resolvedPolisherModel,
          thinkingLevel: resolvedPolisherThinking,
        };
      } else {
        if (patchExists) {
          roles.revisor = resolveRequiredRole({
            role: 'revisor',
            qid,
            locale,
            model: firstNonEmpty(
              roleOverrides?.revisor?.model,
              patchData?.revisorModel,
            ),
            thinkingLevel: firstNonEmpty(
              roleOverrides?.revisor?.thinkingLevel,
              patchData?.revisorThinkingLevel,
            ),
            fileHint: `revisorModel/revisorThinkingLevel in ${work.patchFileName}`,
          });
        }
        if (work.recheckRaw !== undefined) {
          roles.rechecker = resolveRequiredRole({
            role: 'rechecker',
            qid,
            locale,
            model: firstNonEmpty(
              roleOverrides?.rechecker?.model,
              recheckData?.checkerModel,
            ),
            thinkingLevel: firstNonEmpty(
              roleOverrides?.rechecker?.thinkingLevel,
              recheckData?.checkerThinkingLevel,
            ),
            fileHint: `checkerModel/checkerThinkingLevel in ${work.recheckFileName}`,
          });
        }
      }
    } else {
      for (const role of OPTIONAL_HUMAN_ROLES) {
        const resolved = resolveOptionalRole(role, roleOverrides?.[role]);
        if (resolved) roles[role] = resolved;
      }
    }

    const promptHash = await computeLocalePromptHash(locale, promptsDir);
    const stored: StoredProfile = {
      overview: draft.overview,
      keyMoments: draft.keyMoments,
      interestingFacts: draft.interestingFacts,
      connections: draft.connections,
      meta: {
        qid: subject.qid,
        locale,
        subjectDates: draft.subjectDates,
        approvedAt: new Date().toISOString(),
        ...(locale === 'ru' && draft.sourceHash
          ? { sourceHash: draft.sourceHash }
          : {}),
        roles,
        ...(harness ? { harness } : {}),
        promptVersion: CURRENT_PROMPT_VERSION,
        promptHash,
        approval: humanApproved ? 'human' : 'checker',
        revised: patchExists,
      },
    };

    const targetPath =
      existing?.filePath ??
      committedProfilePath(
        subject.lane,
        subject.qid,
        subject.slug,
        locale,
        rawProfilesDir,
      );
    await writeJsonFile(targetPath, stored);
    return { filePath: targetPath, qid, locale };
  }

  function resolveCommittedFilePath(inputPath: string): string {
    const fromCwd = path.resolve(inputPath);
    if (existsSync(fromCwd)) return fromCwd;
    const repoRoot = path.resolve(PACKAGE_DIR, '..', '..');
    const fromRepo = path.resolve(repoRoot, inputPath);
    if (existsSync(fromRepo)) return fromRepo;
    return fromCwd;
  }

  async function validateCommitted(
    filePaths?: readonly string[],
  ): Promise<ValidateCommittedResult> {
    const subjectByQid = getSubjectByQid();
    const issues: string[] = [];

    let targets: string[];
    if (filePaths && filePaths.length > 0) {
      targets = filePaths.map(resolveCommittedFilePath);
    } else {
      const committed = await readCommittedProfiles(rawProfilesDir);
      targets = committed.map((record) => record.filePath);
    }

    const enCache = new Map<string, StoredProfile | null>();
    async function loadEnglishFor(
      qid: string,
    ): Promise<StoredProfile | undefined> {
      if (enCache.has(qid)) return enCache.get(qid) ?? undefined;
      const found = await findCommittedProfile(qid, 'en', rawProfilesDir);
      enCache.set(qid, found?.profile ?? null);
      return found?.profile;
    }

    for (const filePath of targets) {
      const label = path.relative(rawProfilesDir, filePath).startsWith('..')
        ? filePath
        : path.relative(rawProfilesDir, filePath);

      let raw: unknown;
      try {
        raw = JSON.parse(await readFile(filePath, 'utf8'));
      } catch (error) {
        issues.push(
          `${label}: invalid JSON (${error instanceof Error ? error.message : String(error)})`,
        );
        continue;
      }

      const parsed = StoredProfileSchema.safeParse(raw);
      if (!parsed.success) {
        for (const issue of formatZodIssues(parsed.error)) {
          issues.push(`${label}: ${issue}`);
        }
        continue;
      }
      const profile = parsed.data;
      if (profile.meta.locale === 'en') {
        enCache.set(profile.meta.qid, profile);
      }

      const enProfile =
        profile.meta.locale === 'ru'
          ? await loadEnglishFor(profile.meta.qid)
          : undefined;

      const findings = validateCommittedProfile({
        profile,
        label,
        subjectByQid,
        englishProfile: enProfile,
        filePath,
      });

      if (findings.membershipError) {
        issues.push(findings.membershipError);
        continue;
      }

      issues.push(
        ...findings.pathIssues,
        ...findings.markupErrors,
        ...findings.connectionIssues,
      );

      if (!findings.freshness.fresh) {
        issues.push(`${label}: ${findings.freshness.reason}`);
      }
    }

    return { ok: issues.length === 0, checked: targets.length, issues };
  }

  return {
    status,
    prepare,
    fetchSource: fetchWorkspaceSource,
    fetchSources: fetchWorkspaceSources,
    findEntities,
    validate,
    validateCommitted,
    applyPatch,
    promote,
  };
}
