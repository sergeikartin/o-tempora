import { createHash } from 'node:crypto';
import { z } from 'zod';

export const ProfileLocaleSchema = z.enum(['en', 'ru']);
export type ProfileLocale = z.infer<typeof ProfileLocaleSchema>;

export const QidSchema = z
  .string()
  .regex(/^Q[1-9]\d*$/, 'Expected a Wikidata QID such as Q937');

export function isSafePublicHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      url.hostname.length > 0 &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export const PublicUrlSchema = z
  .string()
  .min(1)
  .refine(isSafePublicHttpUrl, 'Expected a public http(s) URL');

export const YearMonthSchema = z.strictObject({
  year: z.number().int(),
  month: z.number().int().min(1).max(12).optional(),
  approximate: z.literal(true).optional(),
});

export const KeyMomentPeriodSchema = z
  .strictObject({
    start: YearMonthSchema,
    end: YearMonthSchema,
  })
  .refine(
    ({ start, end }) =>
      end.year > start.year ||
      (end.year === start.year &&
        start.month !== undefined &&
        end.month !== undefined &&
        end.month > start.month),
    'period.end must be strictly after period.start',
  );

export const KeyMomentSchema = z
  .strictObject({
    date: z.string().trim().min(1),
    title: z.string().trim().min(1),
    text: z.string().trim().min(1),
    sourceUrl: PublicUrlSchema.optional(),
    at: YearMonthSchema.optional(),
    period: KeyMomentPeriodSchema.optional(),
  })
  .refine(
    (moment) => !(moment.at && moment.period),
    'Key Moment cannot specify both "at" and "period"',
  );
export type KeyMoment = z.infer<typeof KeyMomentSchema>;

export const InterestingFactSchema = z.strictObject({
  text: z.string().trim().min(1),
  isLegend: z.boolean(),
  sourceUrl: PublicUrlSchema.optional(),
});
export type InterestingFact = z.infer<typeof InterestingFactSchema>;

export const ConnectionSchema = z.strictObject({
  qid: QidSchema,
  reason: z.string().trim().min(1),
});
export type RawConnection = z.infer<typeof ConnectionSchema>;

export const ProfileContentSchema = z.strictObject({
  overview: z.string().trim().min(1),
  keyMoments: z.array(KeyMomentSchema).min(1).max(4),
  interestingFacts: z.array(InterestingFactSchema).max(4),
  connections: z.array(ConnectionSchema),
});
export type ProfileContent = z.infer<typeof ProfileContentSchema>;

// Shared draft schema for both English and Russian `.work/<QID>/<locale>.draft.json`.
export const ProfileDraftSchema = ProfileContentSchema.extend({
  qid: QidSchema,
  subjectDates: z.string().trim().min(1),
  sourceHash: z.string().trim().min(1).optional(),
  writerModel: z.string().trim().min(1).optional(),
  writerThinkingLevel: z.string().trim().min(1).optional(),
  translatorModel: z.string().trim().min(1).optional(),
  translatorThinkingLevel: z.string().trim().min(1).optional(),
});
export type ProfileDraft = z.infer<typeof ProfileDraftSchema>;

const NumericIndexKey = z
  .string()
  .regex(/^\d+$/, 'Expected a non-negative array index');

// Shared field-only patch schema for the 1-round revision loop.
export const ProfilePatchSchema = z
  .strictObject({
    revisorModel: z.string().trim().min(1).optional(),
    revisorThinkingLevel: z.string().trim().min(1).optional(),
    overview: z.string().trim().min(1).optional(),
    keyMoments: z
      .record(NumericIndexKey, KeyMomentSchema.nullable())
      .optional(),
    interestingFacts: z
      .record(NumericIndexKey, InterestingFactSchema.nullable())
      .optional(),
    connections: z
      .record(NumericIndexKey, ConnectionSchema.nullable())
      .optional(),
  })
  .refine(
    (patch) =>
      patch.overview !== undefined ||
      (patch.keyMoments !== undefined &&
        Object.keys(patch.keyMoments).length > 0) ||
      (patch.interestingFacts !== undefined &&
        Object.keys(patch.interestingFacts).length > 0) ||
      (patch.connections !== undefined &&
        Object.keys(patch.connections).length > 0),
    'Patch must modify or drop at least one field',
  );
export type ProfilePatch = z.infer<typeof ProfilePatchSchema>;

export const CheckItemSchema = z.strictObject({
  path: z.string().trim().min(1),
  status: z.enum(['pass', 'blocker']),
  note: z.string().trim().min(1),
});

export const CheckBlockerSchema = z.strictObject({
  path: z.string().trim().min(1),
  issue: z.string().trim().min(1),
  fix: z.string().trim().min(1),
});

// Shared checker verdict schema for English and Russian check / recheck replies.
export const CheckVerdictSchema = z
  .strictObject({
    qid: QidSchema,
    locale: ProfileLocaleSchema,
    verdict: z.enum(['pass', 'revise', 'escalate']),
    checkerModel: z.string().trim().min(1).optional(),
    checkerThinkingLevel: z.string().trim().min(1).optional(),
    checks: z.array(CheckItemSchema).min(1),
    blockers: z.array(CheckBlockerSchema),
    suggestions: z.array(z.string().trim().min(1)).default([]),
  })
  .superRefine((value, ctx) => {
    if (value.verdict === 'pass' && value.blockers.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['blockers'],
        message: 'A passing verdict cannot contain blockers',
      });
    }
    if (value.verdict === 'revise' && value.blockers.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['blockers'],
        message: 'A revise verdict must include at least one blocker',
      });
    }
  });
export type CheckVerdict = z.infer<typeof CheckVerdictSchema>;

export const CURRENT_PROMPT_VERSION = 6;

export const ProfileHarnessSchema = z.enum(['codex', 'claude', 'agy']);
export type ProfileHarness = z.infer<typeof ProfileHarnessSchema>;

export const ProfileApprovalSchema = z.enum(['checker', 'human']);
export type ProfileApproval = z.infer<typeof ProfileApprovalSchema>;

export const ProfileRoleModelSchema = z.strictObject({
  model: z.string().trim().min(1),
  thinkingLevel: z.string().trim().min(1).optional(),
});
export type ProfileRoleModel = z.infer<typeof ProfileRoleModelSchema>;

export const ProfileRolesSchema = z.strictObject({
  writer: ProfileRoleModelSchema.optional(),
  translator: ProfileRoleModelSchema.optional(),
  checker: ProfileRoleModelSchema.optional(),
  revisor: ProfileRoleModelSchema.optional(),
  polisher: ProfileRoleModelSchema.optional(),
  rechecker: ProfileRoleModelSchema.optional(),
});
export type ProfileRoles = z.infer<typeof ProfileRolesSchema>;

export const ProfileMetaSchema = z.strictObject({
  qid: QidSchema,
  locale: ProfileLocaleSchema,
  subjectDates: z.string().trim().min(1),
  approvedAt: z.string().trim().min(1),
  sourceHash: z.string().trim().min(1).optional(),
  roles: ProfileRolesSchema.optional(),
  harness: ProfileHarnessSchema.optional(),
  promptVersion: z.number().int().positive().optional(),
  promptHash: z.string().trim().min(1).optional(),
  approval: ProfileApprovalSchema.optional(),
  revised: z.boolean().optional(),
});
export type ProfileMeta = z.infer<typeof ProfileMetaSchema>;

// Shared committed Profile schema stored under `data/raw/profiles/<lane>/`.
export const StoredProfileSchema = ProfileContentSchema.extend({
  meta: ProfileMetaSchema,
}).superRefine((value, ctx) => {
  if (value.meta.locale === 'ru' && !value.meta.sourceHash) {
    ctx.addIssue({
      code: 'custom',
      path: ['meta', 'sourceHash'],
      message: 'Russian Profiles must record meta.sourceHash',
    });
  }
  const roles = value.meta.roles;
  if (roles) {
    if (value.meta.locale === 'en') {
      if (roles.translator) {
        ctx.addIssue({
          code: 'custom',
          path: ['meta', 'roles', 'translator'],
          message:
            'English Profiles should use meta.roles.writer, not translator',
        });
      }
    } else if (roles.writer) {
      ctx.addIssue({
        code: 'custom',
        path: ['meta', 'roles', 'writer'],
        message:
          'Russian Profiles should use meta.roles.translator, not writer',
      });
    }
  }
});
export type StoredProfile = z.infer<typeof StoredProfileSchema>;

// Hashes the English prose and structural fields that Russian translation depends on.
// Updating only a citation URL does not invalidate translated prose.
export function computeEnglishSourceHash(content: ProfileContent): string {
  const canonical = {
    overview: content.overview,
    keyMoments: content.keyMoments.map(({ date, title, text }) => ({
      date,
      title,
      text,
    })),
    interestingFacts: content.interestingFacts.map(({ text, isLegend }) => ({
      text,
      isLegend,
    })),
    connections: content.connections.map(({ qid, reason }) => ({
      qid,
      reason,
    })),
  };
  return createHash('sha256')
    .update(JSON.stringify(canonical))
    .digest('hex')
    .slice(0, 16);
}

// Hashes the active role prompts (writer+checker for EN, translator+checker for RU)
// so committed Profiles carry an exact, zero-maintenance prompt fingerprint.
export function computePromptHash(promptTexts: readonly string[]): string {
  const normalized = promptTexts.map((text) => text.replace(/\r\n/g, '\n'));
  return createHash('sha256')
    .update(JSON.stringify(normalized))
    .digest('hex')
    .slice(0, 16);
}

export function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const where = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
    return `${where}${issue.message}`;
  });
}
