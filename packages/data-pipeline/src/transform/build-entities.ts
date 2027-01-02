import type {
  EntityDetails,
  HistoricalEvent,
  Person,
  YearMonth,
} from '@o-tempora/shared-types';
import {
  EVENT_CATEGORY_TO_GROUP,
  type EventCategory,
} from '../curated-categories.ts';
import { imageFields } from './image-fields.ts';
import type { TaggedEvent, TaggedPerson } from './index.ts';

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
// tagline presence, date resolution) is decided once from each row's English
// fields regardless of `lang`; only the per-field text (name/tagline/description)
// varies, falling back to English where the Russian value didn't resolve. Both
// files therefore share the same entity set.
export type Lang = 'en' | 'ru';

// Wikidata labels and taglines frequently start with a lowercase letter (e.g.
// "general relativity", "город федерального значения Российской Федерации").
// Sentence-case the leading letter at output time while preserving brand/camelCase
// tokens ("iPhone", "mRNA") and short nobiliary/Arabic particles ("al-Maʾmun",
// "аз-Зубайр", "д’Артаньян") where an uppercase letter follows a 1–3 letter prefix.
const PRESERVE_LEADING_LOWERCASE =
  /^\p{Ll}+(?=\p{Lu})|^\p{Ll}{1,3}[-'’]\p{Lu}/u;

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

interface ValidatedEventRow {
  name: string;
  article: string;
  tagline: string;
  year: number;
  month?: number;
  category: EventCategory;
}

function validateEventRow(
  row: {
    label?: string;
    article?: string;
    tagline?: string;
    year?: number;
    month?: number;
    category?: EventCategory;
  },
  reasons: Record<string, number>,
): ValidatedEventRow | undefined {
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

function isReversedPeriod(
  startYear: number,
  startMonth: number | undefined,
  endYear: number,
  endMonth: number | undefined,
): boolean {
  return (
    endYear < startYear ||
    (endYear === startYear &&
      startMonth !== undefined &&
      endMonth !== undefined &&
      endMonth < startMonth)
  );
}

// Pantheon's CSV lacks precision/circa qualifiers, so BCE dates without a
// recorded month are treated as approximate estimates rather than exact years.
function personYearMonth(year: number, month: number | undefined): YearMonth {
  return yearMonth(
    year,
    month,
    year < 0 && month === undefined ? true : undefined,
  );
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
        start: personYearMonth(row.birthyear, row.birthmonth),
        end:
          row.deathyear === undefined
            ? undefined
            : personYearMonth(row.deathyear, row.deathmonth),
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

// sitelinks<=0 means fetch-curated-enrichment.ts couldn't resolve this QID
// (transformEvents's `?? 0`), so the row is dropped rather than treated as
// a zero-sitelink item.
//
// Shape follows what enrichment resolved, not `category`: a resolved endYear
// (P582) makes a period-shaped HistoricalEvent (e.g. World War II, Black
// Death), otherwise a point.
export function buildEvents(
  rows: TaggedEvent[],
  lang: Lang = 'en',
): { events: Unslugged<BuiltEntity<HistoricalEvent>>[]; report: DropReport } {
  const events: Unslugged<BuiltEntity<HistoricalEvent>>[] = [];
  const reasons: Record<string, number> = {};

  for (const row of rows) {
    const validated = validateEventRow(row, reasons);
    if (!validated) continue;
    if (row.sitelinks <= 0) {
      record(reasons, 'missing sitelinks (enrichment failed)');
      continue;
    }

    if (
      row.endYear !== undefined &&
      isReversedPeriod(
        validated.year,
        validated.month,
        row.endYear,
        row.endMonth,
      )
    ) {
      record(reasons, 'implausible date range');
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
      categoryGroup: EVENT_CATEGORY_TO_GROUP[validated.category],
      regionTags: row.regionTags,
      fameScore: row.fameScore,
      tagline: resolveField(validated.tagline, row.taglineRu, lang),
      wikipediaUrl: validated.article,
      ...(row.isBackdrop ? { isBackdrop: true as const } : {}),
      ...imageFields(row.id, row.image, row.imageAttribution),
      ...(description ? { description } : {}),
    };

    if (row.endYear !== undefined) {
      events.push({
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
      events.push({
        ...shared,
        at: yearMonth(validated.year, validated.month, row.approximateDate),
      });
    }
  }

  return {
    events,
    report: { dropped: rows.length - events.length, reasons },
  };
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
