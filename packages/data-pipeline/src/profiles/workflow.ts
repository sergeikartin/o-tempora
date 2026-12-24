import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { ProfileLane } from '@o-tempora/shared-types';
import { applyProfilePatch } from './patch.ts';
import {
  type CheckVerdict,
  CURRENT_PROMPT_VERSION,
  computeEnglishSourceHash,
  computePromptHash,
  formatZodIssues,
  ProfileDraftSchema,
  type ProfileHarness,
  type ProfileLocale,
  type ProfileRoleModel,
  type ProfileRoles,
  type StoredProfile,
  StoredProfileSchema,
} from './schemas.ts';
import {
  fetchSource,
  readSourceIndex,
  resolveDraftSourcePaths,
  resolveRussianWikipediaUrl,
} from './sources.ts';
import {
  committedProfilePath,
  findCommittedProfile,
  PACKAGE_DIR,
  PROMPTS_DIR,
  RAW_PROFILES_DIR,
  readCommittedProfiles,
  readJsonIfExists,
  SOURCES_DIR,
  WORK_DIR,
  workFile,
  writeJsonFile,
} from './store.ts';
import { formatDates, type ProfileSubject, SUBJECT_TYPE } from './subjects.ts';
import { timeSpan } from './timing.ts';
import {
  assertProfileMarkup,
  checkProfileFreshness,
  validateCheck,
  validateDraft,
  validatePatch,
} from './validate.ts';

export type ProfileStage =
  | 'missing'
  | 'approved'
  | 'stale'
  | 'needs-review'
  | 'awaiting-english';

export type StatusScope = 'legendary' | 'mainstream' | 'all';

export type WorkArtifactKind = 'draft' | 'patch' | 'check' | 'recheck';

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
  writerModel?: string;
  writerThinkingLevel?: string;
  translatorModel?: string;
  translatorThinkingLevel?: string;
  checkerModel?: string;
  checkerThinkingLevel?: string;
  revisorModel?: string;
  revisorThinkingLevel?: string;
  polisherModel?: string;
  polisherThinkingLevel?: string;
  recheckerModel?: string;
  recheckerThinkingLevel?: string;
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

type ProfileRoleName = keyof ProfileRoles;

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
  model?: string,
  thinkingLevel?: string,
): ProfileRoleModel | undefined {
  const trimmedModel = model?.trim();
  const trimmedThinking = thinkingLevel?.trim();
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

async function readCheckState(
  qid: string,
  locale: ProfileLocale,
  workDir: string,
): Promise<{ hasDraft: boolean; needsReviewReason?: string }> {
  const draft = await readJsonIfExists(
    workFile(qid, `${locale}.draft.json`, workDir),
  );
  const recheckRaw = await readJsonIfExists(
    workFile(qid, `${locale}.recheck.json`, workDir),
  );
  if (recheckRaw !== undefined) {
    const parsed = validateCheck(recheckRaw, { qid, locale });
    if (parsed.ok && parsed.data) {
      if (parsed.data.verdict === 'pass') {
        return { hasDraft: draft !== undefined };
      }
      const summary =
        parsed.data.blockers[0]?.issue ??
        `recheck verdict: ${parsed.data.verdict}`;
      return { hasDraft: draft !== undefined, needsReviewReason: summary };
    }
  }
  const checkRaw = await readJsonIfExists(
    workFile(qid, `${locale}.check.json`, workDir),
  );
  if (checkRaw !== undefined) {
    const parsed = validateCheck(checkRaw, { qid, locale });
    if (parsed.ok && parsed.data && parsed.data.verdict !== 'pass') {
      const summary =
        parsed.data.blockers[0]?.issue ??
        `check verdict: ${parsed.data.verdict}`;
      return { hasDraft: draft !== undefined, needsReviewReason: summary };
    }
  }
  return { hasDraft: draft !== undefined };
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
          const work = await readCheckState(subject.qid, 'en', workDir);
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
            const work = await readCheckState(subject.qid, 'ru', workDir);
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
            keyMoments: english.keyMoments,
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
      const result = validatePatch(raw);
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
    if (polish && locale !== 'ru') {
      throw new Error('--polish is only supported for --locale=ru');
    }
    const draftPath = workFile(qid, `${locale}.draft.json`, workDir);
    const recheckPath = workFile(qid, `${locale}.recheck.json`, workDir);
    const checkPath = workFile(qid, `${locale}.check.json`, workDir);
    const patchPath = workFile(qid, `${locale}.patch.json`, workDir);

    const [draftRaw, recheckRaw, checkRaw, patchRaw] = await Promise.all([
      readJsonIfExists(draftPath),
      polish ? Promise.resolve(undefined) : readJsonIfExists(recheckPath),
      polish ? Promise.resolve(undefined) : readJsonIfExists(checkPath),
      readJsonIfExists(patchPath),
    ]);
    if (draftRaw === undefined) throw new Error(`Missing draft: ${draftPath}`);
    const verdictRaw = recheckRaw ?? checkRaw;
    if (!polish && verdictRaw === undefined) {
      throw new Error(`Missing check: ${checkPath}`);
    }
    if (patchRaw === undefined) throw new Error(`Missing patch: ${patchPath}`);

    const patchResult = validatePatch(patchRaw);
    if (!patchResult.ok || !patchResult.data) {
      throw new Error(`Invalid patch: ${patchResult.issues.join('; ')}`);
    }

    const byQid = getSubjectByQid();
    const subject = byQid.get(qid);
    if (!subject) throw new Error(`Unknown dataset QID: ${qid}`);

    const initialDraft = ProfileDraftSchema.safeParse(draftRaw);
    if (!initialDraft.success) {
      throw new Error(
        `Invalid base draft: ${formatZodIssues(initialDraft.error).join('; ')}`,
      );
    }

    let merged: ReturnType<typeof applyProfilePatch>['draft'];
    let patchedPaths: string[];
    if (polish) {
      ({ draft: merged, patchedPaths } = applyProfilePatch(
        initialDraft.data,
        patchResult.data,
        { mode: 'polish' },
      ));
    } else {
      const checkResult = validateCheck(verdictRaw, { qid, locale });
      if (!checkResult.ok || !checkResult.data) {
        throw new Error(
          `Invalid check verdict: ${checkResult.issues.join('; ')}`,
        );
      }
      ({ draft: merged, patchedPaths } = applyProfilePatch(
        initialDraft.data,
        patchResult.data,
        { mode: 'revise', check: checkResult.data },
      ));
    }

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

    await writeJsonFile(draftPath, merged);
    return {
      ok: true,
      qid,
      locale,
      patchedPaths,
      draftPath,
    };
  }

  async function promote({
    qid,
    locale,
    force = false,
    humanApproved = false,
    writerModel,
    writerThinkingLevel,
    translatorModel,
    translatorThinkingLevel,
    checkerModel: checkerModelOverride,
    checkerThinkingLevel: checkerThinkingLevelOverride,
    revisorModel,
    revisorThinkingLevel,
    polisherModel,
    polisherThinkingLevel,
    recheckerModel,
    recheckerThinkingLevel,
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

    const englishProfile =
      locale === 'ru'
        ? (await findCommittedProfile(qid, 'en', rawProfilesDir))?.profile
        : undefined;

    const draftPath = workFile(qid, `${locale}.draft.json`, workDir);
    const draftRaw = await readJsonIfExists(draftPath);
    if (draftRaw === undefined) {
      throw new Error(`Missing draft file: ${draftPath}`);
    }

    const sourceIndex =
      locale === 'en' ? await readSourceIndex(sourcesDir) : undefined;
    const draftValidation = validateDraft(draftRaw, {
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

    const patchFileName = `${locale}.patch.json`;
    const checkFileName = `${locale}.check.json`;
    const recheckFileName = `${locale}.recheck.json`;
    const [patchRaw, checkRaw, recheckRaw] = await Promise.all([
      readJsonIfExists(workFile(qid, patchFileName, workDir)),
      readJsonIfExists(workFile(qid, checkFileName, workDir)),
      readJsonIfExists(workFile(qid, recheckFileName, workDir)),
    ]);

    const patchExists = patchRaw !== undefined;
    const patchData =
      patchRaw !== undefined ? validatePatch(patchRaw).data : undefined;
    const initialCheckValidation =
      checkRaw !== undefined
        ? validateCheck(checkRaw, { qid, locale })
        : undefined;
    const initialCheckData = initialCheckValidation?.ok
      ? initialCheckValidation.data
      : undefined;

    let recheckData: CheckVerdict | undefined;
    let ruDirectPolish = false;
    if (!humanApproved) {
      let verdictFileName = checkFileName;
      let chosenRaw: unknown;
      if (recheckRaw !== undefined) {
        verdictFileName = recheckFileName;
        chosenRaw = recheckRaw;
      } else if (patchExists) {
        // Russian supports direct language-polish patches (`apply-patch --locale=ru --polish`)
        // followed by a passing `ru.check.json` from the translation checker. Any English patch
        // or a Russian `revise` verdict still requires an independent `recheck.json`.
        ruDirectPolish =
          locale === 'ru' && initialCheckData?.verdict === 'pass';
        if (ruDirectPolish) {
          verdictFileName = checkFileName;
          chosenRaw = checkRaw;
        } else {
          throw new Error(
            `Missing checker verdict: ${recheckFileName} (or pass --human-approved after manual review)`,
          );
        }
      } else {
        verdictFileName = checkFileName;
        chosenRaw = checkRaw;
      }

      if (chosenRaw === undefined) {
        throw new Error(
          `Missing checker verdict: ${verdictFileName} (or pass --human-approved after manual review)`,
        );
      }
      const checkValidation = validateCheck(chosenRaw, { qid, locale });
      if (!checkValidation.ok || !checkValidation.data) {
        throw new Error(
          `Invalid checker verdict (${verdictFileName}): ${checkValidation.issues.join('; ')}`,
        );
      }
      const verdict: CheckVerdict = checkValidation.data;
      if (verdict.verdict !== 'pass') {
        throw new Error(
          `Cannot promote ${qid} (${locale}): latest verdict is "${verdict.verdict}" (${verdict.blockers.length} blocker(s))`,
        );
      }
      if (recheckRaw !== undefined) {
        recheckData = verdict;
      }
    }

    const draft = draftValidation.data;
    const roles: ProfileRoles = {};

    if (locale === 'en') {
      roles.writer = resolveRequiredRole({
        role: 'writer',
        qid,
        locale,
        model: firstNonEmpty(writerModel, draft.writerModel),
        thinkingLevel: firstNonEmpty(
          writerThinkingLevel,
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
          translatorModel,
          writerModel,
          draft.translatorModel,
          draft.writerModel,
        ),
        thinkingLevel: firstNonEmpty(
          translatorThinkingLevel,
          writerThinkingLevel,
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
          checkerModelOverride,
          initialCheckData?.checkerModel,
        ),
        thinkingLevel: firstNonEmpty(
          checkerThinkingLevelOverride,
          initialCheckData?.checkerThinkingLevel,
        ),
        fileHint: `checkerModel/checkerThinkingLevel in ${checkFileName}`,
      });

      if (ruDirectPolish) {
        const resolvedPolisherModel =
          firstNonEmpty(
            polisherModel,
            revisorModel,
            patchData?.revisorModel,
            roles.checker.model,
          ) ?? roles.checker.model;
        assertExactModelId(resolvedPolisherModel, 'polisherModel');
        const resolvedPolisherThinking =
          firstNonEmpty(
            polisherThinkingLevel,
            revisorThinkingLevel,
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
            model: firstNonEmpty(revisorModel, patchData?.revisorModel),
            thinkingLevel: firstNonEmpty(
              revisorThinkingLevel,
              patchData?.revisorThinkingLevel,
            ),
            fileHint: `revisorModel/revisorThinkingLevel in ${patchFileName}`,
          });
        }
        if (recheckRaw !== undefined) {
          roles.rechecker = resolveRequiredRole({
            role: 'rechecker',
            qid,
            locale,
            model: firstNonEmpty(recheckerModel, recheckData?.checkerModel),
            thinkingLevel: firstNonEmpty(
              recheckerThinkingLevel,
              recheckData?.checkerThinkingLevel,
            ),
            fileHint: `checkerModel/checkerThinkingLevel in ${recheckFileName}`,
          });
        }
      }
    } else {
      const explicitChecker = resolveOptionalRole(
        'checker',
        checkerModelOverride,
        checkerThinkingLevelOverride,
      );
      if (explicitChecker) roles.checker = explicitChecker;
      const explicitRevisor = resolveOptionalRole(
        'revisor',
        revisorModel,
        revisorThinkingLevel,
      );
      if (explicitRevisor) roles.revisor = explicitRevisor;
      if (locale === 'ru') {
        const explicitPolisher = resolveOptionalRole(
          'polisher',
          polisherModel,
          polisherThinkingLevel,
        );
        if (explicitPolisher) roles.polisher = explicitPolisher;
      }
      const explicitRechecker = resolveOptionalRole(
        'rechecker',
        recheckerModel,
        recheckerThinkingLevel,
      );
      if (explicitRechecker) roles.rechecker = explicitRechecker;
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
    const subjects = getSubjects();
    const subjectByQid = new Map(subjects.map((s) => [s.qid, s]));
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

      const subject = subjectByQid.get(profile.meta.qid);
      if (!subject) {
        issues.push(
          `${label}: ${profile.meta.qid} is not an entity in the dataset`,
        );
        continue;
      }

      const expectedFileName = `${subject.qid}-${subject.slug}.${profile.meta.locale}.json`;
      const actualFileName = path.basename(filePath);
      const actualLane = path.basename(path.dirname(filePath));
      if (actualFileName !== expectedFileName || actualLane !== subject.lane) {
        issues.push(
          `${label}: expected path ${subject.lane}/${expectedFileName}`,
        );
      }

      try {
        assertProfileMarkup(profile, label);
      } catch (error) {
        issues.push(error instanceof Error ? error.message : String(error));
      }

      const seenConnections = new Set<string>();
      for (const [i, conn] of profile.connections.entries()) {
        if (conn.qid === subject.qid) {
          issues.push(
            `${label}: connections.${i} cannot connect subject to itself (${conn.qid})`,
          );
        } else if (!subjectByQid.has(conn.qid)) {
          issues.push(
            `${label}: connections.${i} references unknown QID ${conn.qid}`,
          );
        } else if (seenConnections.has(conn.qid)) {
          issues.push(
            `${label}: connections.${i} duplicates connection ${conn.qid}`,
          );
        }
        seenConnections.add(conn.qid);
      }

      const enProfile =
        profile.meta.locale === 'ru'
          ? await loadEnglishFor(subject.qid)
          : undefined;
      const freshness = checkProfileFreshness(
        profile,
        formatDates(subject.dateSpan),
        enProfile,
      );
      if (!freshness.fresh) {
        issues.push(`${label}: ${freshness.reason}`);
      }
    }

    return { ok: issues.length === 0, checked: targets.length, issues };
  }

  return { status, prepare, validate, validateCommitted, applyPatch, promote };
}
