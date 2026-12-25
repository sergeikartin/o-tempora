import path from 'node:path';
import { computeEnglishSourceHash, type StoredProfile } from './schemas.ts';
import { formatDates, type ProfileSubject } from './subject.ts';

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

export function checkProfileConnections(
  subjectQid: string,
  connections: readonly { qid: string }[],
  subjectByQid: ReadonlyMap<string, ProfileSubject>,
  prefix?: string,
): string[] {
  const issues: string[] = [];
  const lead = prefix ? `${prefix}: ` : '';
  const seen = new Set<string>();
  connections.forEach((connection, i) => {
    if (connection.qid === subjectQid) {
      issues.push(
        `${lead}connections.${i}.qid: cannot connect subject to itself (${connection.qid})`,
      );
    } else if (!subjectByQid.has(connection.qid)) {
      issues.push(
        `${lead}connections.${i}.qid: ${connection.qid} is not an entity in the dataset`,
      );
    }
    if (seen.has(connection.qid)) {
      issues.push(
        `${lead}connections.${i}.qid: duplicate target ${connection.qid}`,
      );
    }
    seen.add(connection.qid);
  });
  return issues;
}

export interface CommittedProfileValidationInput {
  profile: StoredProfile;
  label: string;
  subjectByQid: ReadonlyMap<string, ProfileSubject>;
  englishProfile?: StoredProfile;
  filePath?: string;
}

export interface CommittedProfileFindings {
  subject?: ProfileSubject;
  /** Entity missing from dataset. */
  membershipError?: string;
  /** Bold-only markup defects across reader-facing fields. */
  markupErrors: string[];
  /** Freshness status against dataset dates and English sourceHash. */
  freshness: ProfileFreshnessResult;
  /** Committed file path/lane mismatch (checked when filePath is supplied). */
  pathIssues: string[];
  /** Self-link, unknown QID, or duplicate Connection target defects. */
  connectionIssues: string[];
}

// Single authoritative invariant check for committed Profiles, returning
// categorized findings so `build-data` can keep ADR 0026 warn-and-skip
// semantics while `validate-committed` reports every defect in one pass.
export function validateCommittedProfile({
  profile,
  label,
  subjectByQid,
  englishProfile,
  filePath,
}: CommittedProfileValidationInput): CommittedProfileFindings {
  const subject = subjectByQid.get(profile.meta.qid);
  if (!subject) {
    return {
      membershipError: `${label}: ${profile.meta.qid} is not an entity in the dataset`,
      markupErrors: [],
      freshness: { fresh: true },
      pathIssues: [],
      connectionIssues: [],
    };
  }

  const pathIssues: string[] = [];
  if (filePath) {
    const expectedFileName = `${subject.qid}-${subject.slug}.${profile.meta.locale}.json`;
    const actualFileName = path.basename(filePath);
    const actualLane = path.basename(path.dirname(filePath));
    if (actualFileName !== expectedFileName || actualLane !== subject.lane) {
      pathIssues.push(
        `${label}: expected path ${subject.lane}/${expectedFileName}`,
      );
    }
  }

  const markupErrors: string[] = [];
  forEachProfileTextField(profile, (text, fieldPath) => {
    try {
      assertBoldOnlyMarkup(text, `${label}: ${fieldPath}`);
    } catch (error) {
      markupErrors.push(error instanceof Error ? error.message : String(error));
    }
  });

  const connectionIssues = checkProfileConnections(
    subject.qid,
    profile.connections,
    subjectByQid,
    label,
  );

  const freshness = checkProfileFreshness(
    profile,
    formatDates(subject.dateSpan),
    englishProfile,
  );

  return {
    subject,
    markupErrors,
    freshness,
    pathIssues,
    connectionIssues,
  };
}
