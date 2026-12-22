import type {
  Conflict,
  ConflictCategory,
  ConflictEntry,
  ConflictEvent,
  DetailBucket,
  EntityDetails,
  Milestone,
  MilestoneCategory,
  Person,
  YearMonth,
} from '@o-tempora/shared-types';
import {
  DETAIL_BUCKET_COUNT,
  detailBucketForSlug,
} from '@o-tempora/shared-types';
import type {
  TaggedConflict,
  TaggedMilestone,
  TaggedPerson,
} from '../transform/index.ts';
import { imageFields } from './image-fields.ts';

// Full entity record inside the pipeline before marks and lazy details are split.
export type BuiltEntity<T> = T extends unknown ? T & EntityDetails : never;

// What the builders return: an entry before `slug` is attached. A slug is
// unique across every lane (slugs.ts), so it can only be assigned once all
// lanes are built.
export type Unslugged<T> = T extends unknown ? Omit<T, 'slug'> : never;

export interface DropReport {
  dropped: number;
  reasons: Record<string, number>;
}

// The two languages a dataset file is built for. Row inclusion (sitelinks,
// tagline presence, date resolution, parentId chains) is decided once from each
// row's English fields regardless of `lang` (see buildConflicts); only the
// per-field text (name/tagline/description) varies, falling back to English
// where the Russian value didn't resolve. Both files therefore share the same
// entity set.
export type Lang = 'en' | 'ru';

// Wikidata labels and taglines frequently start with a lowercase letter (e.g.
// "general relativity", "город федерального значения Российской Федерации").
// Sentence-case the leading letter at output time while preserving brand/camelCase
// tokens ("iPhone", "mRNA") and nobiliary/Arabic particles ("al-Maʾmun",
// "аз-Зубайр", "д’Артаньян") where an uppercase letter follows the prefix.
const PRESERVE_LEADING_LOWERCASE = /^\p{Ll}+(?:\p{Lu}|[-'’]\p{Lu})/u;

export function capitalizeInitial(text: string): string {
  if (text.length === 0) return text;
  if (PRESERVE_LEADING_LOWERCASE.test(text)) return text;
  const [first] = text;
  if (!first || !/^\p{Ll}$/u.test(first)) return text;
  return first.toUpperCase() + text.slice(first.length);
}

function resolveField(en: string, ru: string | undefined, lang: Lang): string {
  return capitalizeInitial(lang === 'ru' ? (ru ?? en) : en);
}

function resolveOptionalField(
  en: string | undefined,
  ru: string | undefined,
  lang: Lang,
): string | undefined {
  return lang === 'ru' ? (ru ?? en) : en;
}

function record(reasons: Record<string, number>, reason: string): void {
  reasons[reason] = (reasons[reason] ?? 0) + 1;
}

function yearMonth(
  year: number,
  month: number | undefined,
  approximate?: true,
): YearMonth {
  return {
    year,
    ...(month === undefined ? {} : { month }),
    ...(approximate && { approximate }),
  };
}

function optionalYearMonth(
  year: number | undefined,
  month: number | undefined,
): YearMonth | undefined {
  return year === undefined ? undefined : yearMonth(year, month);
}

interface ValidatedEventRow<C> {
  name: string;
  article: string;
  tagline: string;
  year: number;
  month?: number;
  category: C;
}

// Shared by buildConflicts/buildMilestones: both require the same five fields
// before keeping an entry; only what is built from a validated row (the
// Period/PointInTime split) differs, and each lane has its own category type
// (hence the type param).
function validateEventRow<C>(
  row: {
    label?: string;
    article?: string;
    tagline?: string;
    year?: number;
    month?: number;
    category?: C;
  },
  reasons: Record<string, number>,
): ValidatedEventRow<C> | undefined {
  if (!row.label) {
    record(reasons, 'missing name');
    return undefined;
  }
  if (!row.article) {
    record(reasons, 'missing Wikipedia article');
    return undefined;
  }
  if (!row.tagline) {
    record(reasons, 'missing tagline');
    return undefined;
  }
  if (row.year === undefined) {
    record(reasons, 'missing date');
    return undefined;
  }
  if (!row.category) {
    record(reasons, 'no mappable event category');
    return undefined;
  }
  return {
    name: row.label,
    article: row.article,
    tagline: row.tagline,
    year: row.year,
    month: row.month,
    category: row.category,
  };
}

// Above the longest verified human lifespan (Jeanne Calment, 122 years): slack
// for date-precision edge cases, while catching clearly wrong upstream data
// instead of rendering a centuries-wide bar.
const MAX_PLAUSIBLE_LIFESPAN_YEARS = 130;

export function buildPeople(
  rows: TaggedPerson[],
  lang: Lang = 'en',
): { people: Unslugged<BuiltEntity<Person>>[]; report: DropReport } {
  const people: Unslugged<BuiltEntity<Person>>[] = [];
  const reasons: Record<string, number> = {};

  for (const row of rows) {
    if (!row.name) {
      record(reasons, 'missing name');
      continue;
    }
    if (!row.tagline) {
      record(reasons, 'missing tagline');
      continue;
    }
    if (row.birthyear === undefined) {
      record(reasons, 'missing birth year');
      continue;
    }
    if (row.deathyear === undefined && !row.alive) {
      // A missing deathyear means "ongoing" (Period's contract) only for a
      // confirmed-alive person. Pantheon also omits deathyear when the death is
      // unrecorded (e.g. Jack the Ripper), which isn't "ongoing" and shouldn't render
      // through to today.
      record(reasons, 'no deathyear and not confirmed alive');
      continue;
    }
    if (
      row.deathyear !== undefined &&
      (row.deathyear < row.birthyear ||
        row.deathyear - row.birthyear > MAX_PLAUSIBLE_LIFESPAN_YEARS)
    ) {
      record(reasons, 'implausible lifespan');
      continue;
    }
    if (!row.occupationDomain) {
      record(reasons, 'no mappable occupation domain');
      continue;
    }

    const description = resolveOptionalField(
      row.description,
      row.descriptionRu,
      lang,
    );
    people.push({
      id: row.id,
      name: resolveField(row.name, row.nameRu, lang),
      lifespan: {
        start: yearMonth(row.birthyear, row.birthmonth),
        end: optionalYearMonth(row.deathyear, row.deathmonth),
      },
      occupationDomain: row.occupationDomain,
      regionTags: row.regionTags,
      fameScore: row.hpi,
      tagline: resolveField(row.tagline, row.taglineRu, lang),
      wikipediaUrl: row.wikipediaUrl,
      ...imageFields(row.id, row.image, row.imageAttribution),
      ...(description ? { description } : {}),
    });
  }

  return { people, report: { dropped: rows.length - people.length, reasons } };
}

// A curated row's `parentId` chain, validated up from `id` to its root: every
// ancestor must exist among the rows that survived validation (built), every
// ancestor beyond `id` must be a Conflict (a ConflictEvent can't have
// children; see shared-types's parentId), and the chain (Container → level 2 →
// level 3) is capped at 3 entries. Loop-safe without a cycle guard: a cycle
// keeps incrementing depth and trips the cap within 4 iterations.
function validateParentChain(
  id: string,
  built: ReadonlyMap<string, Unslugged<BuiltEntity<ConflictEntry>>>,
): { ok: true } | { ok: false; reason: string } {
  let currentId: string | undefined = id;
  let depth = 0;

  while (currentId !== undefined) {
    const current = built.get(currentId);
    if (!current) return { ok: false, reason: 'parentId not found' };
    depth += 1;
    if (depth > 3) return { ok: false, reason: 'nesting depth exceeded' };
    if (currentId !== id && !('period' in current))
      return { ok: false, reason: 'parentId is not a Conflict' };
    currentId = current.parentId;
  }

  return { ok: true };
}

// Shape follows what enrichment resolved, not `category`: both a start and an
// end date make a Conflict (a Period), one makes a ConflictEvent (a
// PointInTime), neither drops the row as an enrichment failure (shared-types's
// Conflict/ConflictEvent).
export function buildConflicts(
  rows: TaggedConflict[],
  lang: Lang = 'en',
): { entries: Unslugged<BuiltEntity<ConflictEntry>>[]; report: DropReport } {
  const reasons: Record<string, number> = {};
  const built = new Map<string, Unslugged<BuiltEntity<ConflictEntry>>>();

  for (const row of rows) {
    const validated = validateEventRow<ConflictCategory>(row, reasons);
    if (!validated) continue;
    if (row.sitelinks <= 0) {
      record(reasons, 'missing sitelinks (enrichment failed)');
      continue;
    }

    const description = resolveOptionalField(
      row.description,
      row.descriptionRu,
      lang,
    );
    const shared = {
      id: row.id,
      name: resolveField(validated.name, row.labelRu, lang),
      category: validated.category,
      regionTags: row.regionTags,
      fameScore: row.fameScore,
      tagline: resolveField(validated.tagline, row.taglineRu, lang),
      wikipediaUrl: validated.article,
      ...imageFields(row.id, row.image, row.imageAttribution),
      ...(description ? { description } : {}),
      ...(row.parentId ? { parentId: row.parentId } : {}),
    };

    if (row.endYear !== undefined) {
      const conflict: Unslugged<BuiltEntity<Conflict>> = {
        ...shared,
        period: {
          start: yearMonth(
            validated.year,
            validated.month,
            row.approximateDate,
          ),
          end: yearMonth(row.endYear, row.endMonth, row.endApproximateDate),
        },
      };
      built.set(row.id, conflict);
    } else {
      const conflictEvent: Unslugged<BuiltEntity<ConflictEvent>> = {
        ...shared,
        at: yearMonth(validated.year, validated.month, row.approximateDate),
      };
      built.set(row.id, conflictEvent);
    }
  }

  const entries: Unslugged<BuiltEntity<ConflictEntry>>[] = [];
  for (const [id, entry] of built) {
    const result = validateParentChain(id, built);
    if (result.ok) {
      entries.push(entry);
    } else {
      record(reasons, result.reason);
    }
  }

  return {
    entries,
    report: { dropped: rows.length - entries.length, reasons },
  };
}

// sitelinks<=0 means fetch-milestones-enrichment.ts couldn't resolve this QID
// (transformMilestones's `?? 0`), so the row is dropped rather than treated as
// a zero-sitelink item.
//
// Shape follows what enrichment resolved, not `category` (as in buildConflicts):
// a resolved endYear (P582) makes a period-shaped Milestone (e.g. the Black
// Death, 1346-1353), otherwise a point (shared-types's Milestone).
export function buildMilestones(
  rows: TaggedMilestone[],
  lang: Lang = 'en',
): { milestones: Unslugged<BuiltEntity<Milestone>>[]; report: DropReport } {
  const milestones: Unslugged<BuiltEntity<Milestone>>[] = [];
  const reasons: Record<string, number> = {};

  for (const row of rows) {
    const validated = validateEventRow<MilestoneCategory>(row, reasons);
    if (!validated) continue;
    if (row.sitelinks <= 0) {
      record(reasons, 'missing sitelinks (enrichment failed)');
      continue;
    }

    const description = resolveOptionalField(
      row.description,
      row.descriptionRu,
      lang,
    );
    const shared = {
      id: row.id,
      name: resolveField(validated.name, row.labelRu, lang),
      category: validated.category,
      regionTags: row.regionTags,
      fameScore: row.fameScore,
      tagline: resolveField(validated.tagline, row.taglineRu, lang),
      wikipediaUrl: validated.article,
      ...imageFields(row.id, row.image, row.imageAttribution),
      ...(description ? { description } : {}),
    };

    if (row.endYear !== undefined) {
      milestones.push({
        ...shared,
        period: {
          start: yearMonth(
            validated.year,
            validated.month,
            row.approximateDate,
          ),
          end: yearMonth(row.endYear, row.endMonth, row.endApproximateDate),
        },
      });
    } else {
      milestones.push({
        ...shared,
        at: yearMonth(validated.year, validated.month, row.approximateDate),
      });
    }
  }

  return {
    milestones,
    report: { dropped: rows.length - milestones.length, reasons },
  };
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

export function stripDetailFields<T extends EntityDetails>(
  entry: T,
): DistributiveOmit<T, keyof EntityDetails> {
  const {
    description: _description,
    wikipediaUrl: _wikipediaUrl,
    image: _image,
    imageAttribution: _imageAttribution,
    ...mark
  } = entry;
  return mark as DistributiveOmit<T, keyof EntityDetails>;
}

export function extractEntityDetails(entry: EntityDetails): EntityDetails {
  return {
    ...(entry.description ? { description: entry.description } : {}),
    wikipediaUrl: entry.wikipediaUrl,
    ...(entry.image ? { image: entry.image } : {}),
    ...(entry.imageAttribution
      ? { imageAttribution: entry.imageAttribution }
      : {}),
  };
}

export function buildDetailBuckets(
  entries: readonly (EntityDetails & { slug: string; hasProfile?: true })[],
): Map<string, DetailBucket> {
  const buckets = new Map<string, DetailBucket>();
  for (let i = 0; i < DETAIL_BUCKET_COUNT; i++) {
    buckets.set(i.toString(16), {});
  }
  for (const entry of entries) {
    if (entry.hasProfile) continue;
    const bucketId = detailBucketForSlug(entry.slug);
    const bucket = buckets.get(bucketId);
    if (bucket) {
      bucket[entry.slug] = extractEntityDetails(entry);
    }
  }
  return buckets;
}

export function detailLevelOf(
  fameScore: number,
  levelFloors: readonly [number, number, number, number],
): 1 | 2 | 3 | 4 {
  if (fameScore >= levelFloors[0]) return 1;
  if (fameScore >= levelFloors[1]) return 2;
  if (fameScore >= levelFloors[2]) return 3;
  return 4;
}

export interface MarkTierSplit<T> {
  core: T[];
  extended: T[];
}

// Splits a built lane array into the 2 Mark tiers: `core` (Levels 1+2,
// fameScore >= coreFloor) and `extended` (Levels 3+4, everything below).
// Preserves `entries`' order within each tier.
export function splitCoreAndExtended<T extends { fameScore: number }>(
  entries: T[],
  coreFloor: number,
): MarkTierSplit<T> {
  const core: T[] = [];
  const extended: T[] = [];
  for (const entry of entries) {
    if (entry.fameScore >= coreFloor) core.push(entry);
    else extended.push(entry);
  }
  return { core, extended };
}
