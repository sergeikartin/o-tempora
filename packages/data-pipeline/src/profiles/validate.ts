import {
  type CheckVerdict,
  CheckVerdictSchema,
  computeEnglishSourceHash,
  formatZodIssues,
  type ProfileDraft,
  ProfileDraftSchema,
  type ProfileLocale,
  type ProfilePatch,
  ProfilePatchSchema,
  type StoredProfile,
} from './schemas.ts';
import { canonicalSourceKey, type SourceIndex } from './sources.ts';
import { formatDates, type ProfileSubject } from './subjects.ts';

// A shipped Profile's text is `**bold**` and plain prose; web renders the bold
// runs as elements and everything else as text, so markup it would not render
// has to be caught here.
const MARKDOWN_LINK = /\[[^\]]*\]\([^)]*\)/;

function excerpt(text: string): string {
  return text.length > 60 ? `${text.slice(0, 60)}…` : text;
}

export function assertBoldOnlyMarkup(text: string, where: string): void {
  if (text.split('**').length % 2 === 0) {
    throw new Error(`${where}: unpaired "**" in "${excerpt(text)}"`);
  }
  const withoutBold = text.replaceAll('**', '');
  if (
    withoutBold.includes('<') ||
    withoutBold.includes('`') ||
    withoutBold.includes('*') ||
    MARKDOWN_LINK.test(withoutBold)
  ) {
    throw new Error(
      `${where}: markup other than **bold** in "${excerpt(text)}"`,
    );
  }
}

export interface ProfileMarkupContent {
  overview: string;
  keyMoments: readonly { date: string; title: string; text: string }[];
  interestingFacts: readonly { text: string }[];
  connections: readonly { reason: string }[];
}

export function forEachProfileTextField(
  content: ProfileMarkupContent,
  visit: (text: string, fieldPath: string) => void,
): void {
  visit(content.overview, 'overview');
  content.keyMoments.forEach((moment, i) => {
    visit(moment.date, `keyMoments.${i}.date`);
    visit(moment.title, `keyMoments.${i}.title`);
    visit(moment.text, `keyMoments.${i}.text`);
  });
  content.interestingFacts.forEach((fact, i) => {
    visit(fact.text, `interestingFacts.${i}.text`);
  });
  content.connections.forEach((conn, i) => {
    visit(conn.reason, `connections.${i}.reason`);
  });
}

export function assertProfileMarkup(
  content: ProfileMarkupContent,
  prefix: string,
): void {
  forEachProfileTextField(content, (text, fieldPath) => {
    assertBoldOnlyMarkup(text, `${prefix}: ${fieldPath}`);
  });
}

export type ProfileFreshnessResult =
  | { fresh: true }
  | {
      fresh: false;
      code:
        | 'subject-dates-mismatch'
        | 'missing-or-stale-english'
        | 'source-hash-mismatch'
        | 'structure-length-mismatch';
      reason: string;
    };

export function checkProfileFreshness(
  profile: StoredProfile,
  expectedDates: string,
  englishProfile?: StoredProfile,
): ProfileFreshnessResult {
  if (profile.meta.subjectDates !== expectedDates) {
    return {
      fresh: false,
      code: 'subject-dates-mismatch',
      reason: `subjectDates "${profile.meta.subjectDates}" != dataset "${expectedDates}"`,
    };
  }
  if (profile.meta.locale === 'ru') {
    if (!englishProfile || englishProfile.meta.subjectDates !== expectedDates) {
      return {
        fresh: false,
        code: 'missing-or-stale-english',
        reason: englishProfile
          ? 'English Profile is stale'
          : 'No approved English Profile',
      };
    }
    const expectedHash = computeEnglishSourceHash(englishProfile);
    if (profile.meta.sourceHash !== expectedHash) {
      return {
        fresh: false,
        code: 'source-hash-mismatch',
        reason: `sourceHash "${profile.meta.sourceHash ?? ''}" != English "${expectedHash}"`,
      };
    }
    if (
      profile.keyMoments.length !== englishProfile.keyMoments.length ||
      profile.interestingFacts.length !==
        englishProfile.interestingFacts.length ||
      profile.connections.length !== englishProfile.connections.length
    ) {
      return {
        fresh: false,
        code: 'structure-length-mismatch',
        reason: 'structure length does not match English',
      };
    }
  }
  return { fresh: true };
}

export interface ValidationResult<T = unknown> {
  ok: boolean;
  issues: string[];
  data?: T;
}

const ROMAN_VALUES: Record<string, number> = {
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
  X: 10,
  XI: 11,
  XII: 12,
  XIII: 13,
  XIV: 14,
  XV: 15,
  XVI: 16,
  XVII: 17,
  XVIII: 18,
  XIX: 19,
  XX: 20,
  XXI: 21,
};

function extractNumbers(text: string, includeRoman: boolean): Set<string> {
  const values = new Set<string>();
  const normalized = text.replace(/(\d)[,\u00A0\s](?=\d{3}(?!\d))/g, '$1');
  for (const match of normalized.matchAll(/\d+/g)) {
    values.add(String(Number(match[0])));
  }
  if (includeRoman) {
    for (const match of text.matchAll(/\b([IVX]{2,5})\b/g)) {
      const roman = match[1];
      const numeric = roman ? ROMAN_VALUES[roman] : undefined;
      if (numeric !== undefined) values.add(String(numeric));
    }
  }
  return values;
}

function checkDateLabel(label: string, where: string, issues: string[]): void {
  if (/\b0\s*(?:BC|BCE|AD|CE)\b/i.test(label) || /^0$/.test(label.trim())) {
    issues.push(`${where}: historical year zero is invalid ("${label}")`);
  }
  const rangeMatch =
    /^\s*(?:c\.\s*)?(?:AD\s+)?(\d{1,4})\s*[–-]\s*(?:c\.\s*)?(?:AD\s+)?(\d{1,4})(?:\s*(BC|BCE|AD|CE))?\s*$/i.exec(
      label,
    );
  if (rangeMatch?.[1] && rangeMatch[2]) {
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    const era = (rangeMatch[3] ?? '').toUpperCase();
    const isBc = era === 'BC' || era === 'BCE';
    if (isBc ? start < end : start > end) {
      issues.push(`${where}: reversed year range "${label}"`);
    }
  }
}

function checkBoldMarkup(text: string, where: string, issues: string[]): void {
  try {
    assertBoldOnlyMarkup(text, where);
  } catch (error) {
    issues.push(error instanceof Error ? error.message : String(error));
  }
}

export interface ValidateDraftOptions {
  locale: ProfileLocale;
  subject: ProfileSubject;
  subjectByQid: ReadonlyMap<string, ProfileSubject>;
  sourceIndex?: SourceIndex;
  englishProfile?: StoredProfile;
}

export function validateDraft(
  raw: unknown,
  {
    locale,
    subject,
    subjectByQid,
    sourceIndex,
    englishProfile,
  }: ValidateDraftOptions,
): ValidationResult<ProfileDraft> {
  const parsed = ProfileDraftSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, issues: formatZodIssues(parsed.error) };
  }

  const draft = parsed.data;
  const issues: string[] = [];

  if (draft.qid !== subject.qid) {
    issues.push(`qid: expected ${subject.qid}, got ${draft.qid}`);
  }

  const expectedDates = formatDates(subject.dateSpan);
  if (draft.subjectDates !== expectedDates) {
    issues.push(
      `subjectDates: expected "${expectedDates}", got "${draft.subjectDates}"`,
    );
  }

  forEachProfileTextField(draft, (text, fieldPath) => {
    checkBoldMarkup(text, fieldPath, issues);
  });
  draft.keyMoments.forEach((moment, i) => {
    checkDateLabel(moment.date, `keyMoments.${i}.date`, issues);
  });

  const seenConnections = new Set<string>();
  draft.connections.forEach((connection, i) => {
    if (connection.qid === subject.qid) {
      issues.push(`connections.${i}.qid: cannot connect subject to itself`);
    } else if (!subjectByQid.has(connection.qid)) {
      issues.push(
        `connections.${i}.qid: ${connection.qid} is not an entity in the dataset`,
      );
    }
    if (seenConnections.has(connection.qid)) {
      issues.push(`connections.${i}.qid: duplicate target ${connection.qid}`);
    }
    seenConnections.add(connection.qid);
  });

  if (locale === 'en') {
    const checkCachedUrl = (url: string | undefined, where: string) => {
      if (!url) {
        issues.push(`${where}: sourceUrl is required for English drafts`);
        return;
      }
      if (sourceIndex) {
        const key = canonicalSourceKey(url);
        if (!sourceIndex[key]) {
          issues.push(
            `${where}: ${url} has not been fetched via fetch-source (not in .work/sources/index.json)`,
          );
        }
      }
    };
    draft.keyMoments.forEach((moment, i) => {
      checkCachedUrl(moment.sourceUrl, `keyMoments.${i}.sourceUrl`);
    });
    draft.interestingFacts.forEach((fact, i) => {
      checkCachedUrl(fact.sourceUrl, `interestingFacts.${i}.sourceUrl`);
    });
  } else {
    if (!englishProfile) {
      issues.push(
        `Russian draft for ${subject.qid} requires a committed English Profile`,
      );
    } else {
      const expectedHash = computeEnglishSourceHash(englishProfile);
      if (draft.sourceHash !== expectedHash) {
        issues.push(
          `sourceHash: expected "${expectedHash}", got "${draft.sourceHash ?? ''}"`,
        );
      }
      if (draft.keyMoments.length !== englishProfile.keyMoments.length) {
        issues.push(
          `keyMoments: expected ${englishProfile.keyMoments.length} items to match English, got ${draft.keyMoments.length}`,
        );
      }
      if (
        draft.interestingFacts.length !== englishProfile.interestingFacts.length
      ) {
        issues.push(
          `interestingFacts: expected ${englishProfile.interestingFacts.length} items to match English, got ${draft.interestingFacts.length}`,
        );
      }
      if (draft.connections.length !== englishProfile.connections.length) {
        issues.push(
          `connections: expected ${englishProfile.connections.length} items to match English, got ${draft.connections.length}`,
        );
      }

      const checkRussianField = (
        englishText: string,
        russianText: string,
        where: string,
        requireCyrillic = true,
      ) => {
        if (requireCyrillic && !/[А-Яа-яЁё]/.test(russianText)) {
          issues.push(`${where}: expected Russian (Cyrillic) prose`);
        }
        if (englishText.includes('**') && !russianText.includes('**')) {
          issues.push(`${where}: missing **bold** emphasis present in English`);
        }
        const enNumbers = extractNumbers(englishText, false);
        const ruNumbers = extractNumbers(russianText, true);
        for (const num of enNumbers) {
          if (!ruNumbers.has(num)) {
            issues.push(
              `${where}: missing numeric value "${num}" present in English`,
            );
          }
        }
      };

      checkRussianField(englishProfile.overview, draft.overview, 'overview');
      const momentCount = Math.min(
        draft.keyMoments.length,
        englishProfile.keyMoments.length,
      );
      for (let i = 0; i < momentCount; i += 1) {
        const enMoment = englishProfile.keyMoments[i];
        const ruMoment = draft.keyMoments[i];
        if (!enMoment || !ruMoment) continue;
        checkRussianField(
          enMoment.date,
          ruMoment.date,
          `keyMoments.${i}.date`,
          false,
        );
        checkRussianField(
          enMoment.title,
          ruMoment.title,
          `keyMoments.${i}.title`,
        );
        checkRussianField(enMoment.text, ruMoment.text, `keyMoments.${i}.text`);
        if (ruMoment.sourceUrl !== enMoment.sourceUrl) {
          issues.push(
            `keyMoments.${i}.sourceUrl: must match English sourceUrl`,
          );
        }
      }

      const factCount = Math.min(
        draft.interestingFacts.length,
        englishProfile.interestingFacts.length,
      );
      for (let i = 0; i < factCount; i += 1) {
        const enFact = englishProfile.interestingFacts[i];
        const ruFact = draft.interestingFacts[i];
        if (!enFact || !ruFact) continue;
        checkRussianField(
          enFact.text,
          ruFact.text,
          `interestingFacts.${i}.text`,
        );
        if (ruFact.isLegend !== enFact.isLegend) {
          issues.push(
            `interestingFacts.${i}.isLegend: must match English (${enFact.isLegend})`,
          );
        }
        if (ruFact.sourceUrl !== enFact.sourceUrl) {
          issues.push(
            `interestingFacts.${i}.sourceUrl: must match English sourceUrl`,
          );
        }
      }

      const connCount = Math.min(
        draft.connections.length,
        englishProfile.connections.length,
      );
      for (let i = 0; i < connCount; i += 1) {
        const enConn = englishProfile.connections[i];
        const ruConn = draft.connections[i];
        if (!enConn || !ruConn) continue;
        if (ruConn.qid !== enConn.qid) {
          issues.push(
            `connections.${i}.qid: expected ${enConn.qid} to match English, got ${ruConn.qid}`,
          );
        }
        checkRussianField(
          enConn.reason,
          ruConn.reason,
          `connections.${i}.reason`,
        );
      }
    }
  }

  return issues.length === 0
    ? { ok: true, issues: [], data: draft }
    : { ok: false, issues };
}

export function validatePatch(raw: unknown): ValidationResult<ProfilePatch> {
  const parsed = ProfilePatchSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, issues: formatZodIssues(parsed.error) };
  }
  return { ok: true, issues: [], data: parsed.data };
}

export function validateCheck(
  raw: unknown,
  expected?: { qid: string; locale: ProfileLocale },
): ValidationResult<CheckVerdict> {
  const parsed = CheckVerdictSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, issues: formatZodIssues(parsed.error) };
  }
  const issues: string[] = [];
  if (expected) {
    if (parsed.data.qid !== expected.qid) {
      issues.push(`qid: expected ${expected.qid}, got ${parsed.data.qid}`);
    }
    if (parsed.data.locale !== expected.locale) {
      issues.push(
        `locale: expected ${expected.locale}, got ${parsed.data.locale}`,
      );
    }
  }
  return issues.length === 0
    ? { ok: true, issues: [], data: parsed.data }
    : { ok: false, issues };
}
