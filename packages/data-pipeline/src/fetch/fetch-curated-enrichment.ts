import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EVENT_CATEGORIES,
  EVENT_CATEGORY_TO_GROUP,
  type EventCategory,
} from '../curated-categories.ts';
import {
  isApproximatePrecision,
  parseIsoYear,
  parseMonthIfKnown,
} from '../transform/wikidata-date.ts';
import {
  articleVar,
  isArticleUrlsRecord,
  PAGEVIEWS_LANGUAGES,
  type PageviewsLanguage,
} from './pageviews-languages.ts';
import {
  DEFAULT_RAW_DIR,
  filterByQids,
  mergeEnriched,
  parseQidsFlag,
  type QidFilter,
} from './qid-filter.ts';
import {
  buildCuratedEnrichmentQuery,
  CONFLICT_DATE_PROPERTIES,
  EVENT_DATE_PROPERTIES,
} from './queries/curated-enrichment.ts';
import type { SparqlBinding } from './sparql-result-shape.ts';
import {
  createWikimediaClient,
  extractWikidataQid,
  type FetchStageOptions,
} from './wikimedia-client.ts';

export interface LocalizedText {
  en: string;
  ru: string;
}

export interface DateOverride {
  year: number;
  month?: number;
  endYear?: number;
  endMonth?: number;
  // Marks the overridden date as a scholarly estimate; the UI prefixes it
  // with "~".
  approximate?: boolean;
}

export interface CuratedEvent {
  id: string;
  // For curator reference. Display names come from Wikidata unless overridden.
  name: string;
  category: EventCategory;
  // Optional English/Russian label override replacing Wikidata labels.
  displayName?: LocalizedText;
  // Optional English/Russian tagline override replacing Wikidata descriptions.
  tagline?: LocalizedText;
  // Borrow Fame Score inputs from the concept an Event introduced.
  fameSource?: string;
  // The override replaces the whole date. Omitting endYear yields a point even
  // if Wikidata supplies an end date.
  date?: DateOverride;
  // Marks long-lived polities and cultural eras that stay searchable and render
  // full spans on their own page (or when pinned via `?e=<slug>`) without
  // cluttering the default Global Timeline or Profile World Events.
  backdrop?: true;
}

interface CuratedEventsFile {
  events: CuratedEvent[];
}

export interface EnrichedEvent {
  id: string;
  name?: string;
  nameRu?: string;
  category: EventCategory;
  sitelinks?: number;
  wikipediaUrl?: string;
  // Wikipedia article URL per pageviews-basket language, stored verbatim (like
  // `image`; the reader extracts the title), keyed by language code. A missing
  // key means no sitelink in that language: fetch-pageviews.ts counts 0
  // pageviews, with no redirect resolution (docs/adr/0010).
  articleUrls: Partial<Record<PageviewsLanguage, string>>;
  fameSitelinks?: number;
  fameArticleUrls?: Partial<Record<PageviewsLanguage, string>>;
  countries: string[];
  // Raw Wikidata P18 Commons Special:FilePath URI, stored verbatim.
  image?: string;
  tagline?: string;
  taglineRu?: string;
  // Wikidata's claim precision decides whether month is present (see
  // wikidata-date.ts's MONTH_OR_FINER_PRECISION); never defaulted to January.
  approximateDate?: true;
  endApproximateDate?: true;
  year?: number;
  month?: number;
  // With only one resolved date, Output builds a point-shaped entity.
  endYear?: number;
  endMonth?: number;
  backdrop?: true;
}

type EnrichmentFields = Omit<
  EnrichedEvent,
  'id' | 'category' | 'fameSitelinks' | 'fameArticleUrls'
>;

type EnrichedDate = Pick<
  EnrichedEvent,
  | 'year'
  | 'month'
  | 'endYear'
  | 'endMonth'
  | 'approximateDate'
  | 'endApproximateDate'
>;

export function resolveDate(
  override: DateOverride | undefined,
  enriched: EnrichedDate | undefined,
): EnrichedDate {
  const source = override ?? enriched;
  return {
    ...(!override && enriched?.endApproximateDate
      ? { endApproximateDate: true as const }
      : {}),
    year: source?.year,
    month: source?.month,
    endYear: source?.endYear,
    endMonth: source?.endMonth,
    ...((override ? override.approximate : enriched?.approximateDate)
      ? { approximateDate: true as const }
      : {}),
  };
}

const isMonth = (value: unknown): boolean =>
  value === undefined ||
  (Number.isInteger(value) &&
    (value as number) >= 1 &&
    (value as number) <= 12);

function isDateOverride(value: unknown): value is DateOverride {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    Number.isInteger(candidate.year) &&
    isMonth(candidate.month) &&
    (candidate.endYear === undefined || Number.isInteger(candidate.endYear)) &&
    isMonth(candidate.endMonth) &&
    (candidate.endMonth === undefined || candidate.endYear !== undefined) &&
    (candidate.approximate === undefined ||
      typeof candidate.approximate === 'boolean')
  );
}

function isLocalizedText(value: unknown): value is LocalizedText {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.en === 'string' && typeof candidate.ru === 'string';
}

function isCuratedEvent(value: unknown): value is CuratedEvent {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.category === 'string' &&
    (EVENT_CATEGORIES as readonly string[]).includes(candidate.category) &&
    (candidate.displayName === undefined ||
      isLocalizedText(candidate.displayName)) &&
    (candidate.tagline === undefined || isLocalizedText(candidate.tagline)) &&
    (candidate.fameSource === undefined ||
      typeof candidate.fameSource === 'string') &&
    (candidate.date === undefined || isDateOverride(candidate.date)) &&
    (candidate.backdrop === undefined || candidate.backdrop === true)
  );
}

export function validateCuratedEventsFile(data: unknown): CuratedEventsFile {
  const events = (data as Record<string, unknown> | null)?.events;
  if (!Array.isArray(events) || !events.every(isCuratedEvent)) {
    throw new Error('events-curated.raw.json is missing a valid events array.');
  }
  return { events };
}

function isEnrichedEvent(value: unknown): value is EnrichedEvent {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.category === 'string' &&
    (EVENT_CATEGORIES as readonly string[]).includes(candidate.category) &&
    (candidate.name === undefined || typeof candidate.name === 'string') &&
    (candidate.nameRu === undefined || typeof candidate.nameRu === 'string') &&
    (candidate.sitelinks === undefined ||
      typeof candidate.sitelinks === 'number') &&
    (candidate.wikipediaUrl === undefined ||
      typeof candidate.wikipediaUrl === 'string') &&
    isArticleUrlsRecord(candidate.articleUrls) &&
    (candidate.fameSitelinks === undefined ||
      typeof candidate.fameSitelinks === 'number') &&
    (candidate.fameArticleUrls === undefined ||
      isArticleUrlsRecord(candidate.fameArticleUrls)) &&
    Array.isArray(candidate.countries) &&
    candidate.countries.every((country) => typeof country === 'string') &&
    (candidate.image === undefined || typeof candidate.image === 'string') &&
    (candidate.tagline === undefined ||
      typeof candidate.tagline === 'string') &&
    (candidate.taglineRu === undefined ||
      typeof candidate.taglineRu === 'string') &&
    (candidate.approximateDate === undefined ||
      candidate.approximateDate === true) &&
    (candidate.endApproximateDate === undefined ||
      candidate.endApproximateDate === true) &&
    (candidate.year === undefined || typeof candidate.year === 'number') &&
    (candidate.month === undefined || typeof candidate.month === 'number') &&
    (candidate.endYear === undefined ||
      typeof candidate.endYear === 'number') &&
    (candidate.endMonth === undefined ||
      typeof candidate.endMonth === 'number') &&
    (candidate.backdrop === undefined || candidate.backdrop === true)
  );
}

export function validateEnrichedEventsFile(data: unknown): {
  events: EnrichedEvent[];
} {
  const events = (data as Record<string, unknown> | null)?.events;
  if (!Array.isArray(events) || !events.every(isEnrichedEvent)) {
    throw new Error(
      'events-curated-enriched.raw.json is missing a valid events array.',
    );
  }
  return { events };
}

function reduceCuratedEnrichmentBindings(
  bindings: readonly SparqlBinding[],
): Map<string, EnrichmentFields> {
  const enrichmentById = new Map<string, EnrichmentFields>();

  for (const row of bindings) {
    const eventUri = row.event?.value;
    if (!eventUri) continue;
    const id = extractWikidataQid(eventUri);
    if (!id) continue;

    let entry = enrichmentById.get(id);
    if (!entry) {
      entry = { countries: [], articleUrls: {} };
      enrichmentById.set(id, entry);
    }

    if (entry.sitelinks === undefined && row.sitelinks?.value)
      entry.sitelinks = Number(row.sitelinks.value);
    for (const lang of PAGEVIEWS_LANGUAGES) {
      const url = row[articleVar(lang)]?.value;
      if (url && entry.articleUrls[lang] === undefined)
        entry.articleUrls[lang] = url;
    }
    if (entry.wikipediaUrl === undefined && entry.articleUrls.en !== undefined)
      entry.wikipediaUrl = entry.articleUrls.en;
    if (entry.image === undefined && row.image?.value)
      entry.image = row.image.value;
    if (entry.name === undefined && row.nameEn?.value)
      entry.name = row.nameEn.value;
    if (entry.nameRu === undefined && row.nameRu?.value)
      entry.nameRu = row.nameRu.value;
    if (entry.tagline === undefined && row.tagline?.value)
      entry.tagline = row.tagline.value;
    if (entry.taglineRu === undefined && row.taglineRu?.value)
      entry.taglineRu = row.taglineRu.value;

    const countryId = row.country?.value
      ? extractWikidataQid(row.country.value)
      : undefined;
    if (countryId && !entry.countries.includes(countryId))
      entry.countries.push(countryId);

    if (entry.year === undefined && row.date?.value) {
      if (
        row.dateCirca?.value === 'true' ||
        isApproximatePrecision(row.datePrecision?.value)
      ) {
        entry.approximateDate = true;
      }
      entry.year = parseIsoYear(row.date.value);
      entry.month = parseMonthIfKnown(row.date.value, row.datePrecision?.value);
    }
    if (entry.endYear === undefined && row.endDate?.value) {
      if (
        row.endDateCirca?.value === 'true' ||
        isApproximatePrecision(row.endDatePrecision?.value)
      ) {
        entry.endApproximateDate = true;
      }
      entry.endYear = parseIsoYear(row.endDate.value);
      entry.endMonth = parseMonthIfKnown(
        row.endDate.value,
        row.endDatePrecision?.value,
      );
    }
  }

  return enrichmentById;
}

function buildEnrichedEvent(
  event: CuratedEvent,
  enrichmentById: ReadonlyMap<string, EnrichmentFields>,
): EnrichedEvent {
  const enrichment = enrichmentById.get(event.id);
  const fameSource = event.fameSource
    ? enrichmentById.get(event.fameSource)
    : undefined;
  const date = resolveDate(event.date, enrichment);
  return {
    id: event.id,
    name: event.displayName?.en ?? enrichment?.name,
    nameRu: event.displayName?.ru ?? enrichment?.nameRu,
    category: event.category,
    ...date,
    tagline: event.tagline?.en ?? enrichment?.tagline,
    taglineRu: event.tagline?.ru ?? enrichment?.taglineRu,
    sitelinks: enrichment?.sitelinks,
    wikipediaUrl: enrichment?.wikipediaUrl,
    articleUrls: enrichment?.articleUrls ?? {},
    ...(fameSource?.sitelinks !== undefined
      ? { fameSitelinks: fameSource.sitelinks }
      : {}),
    ...(fameSource?.articleUrls !== undefined
      ? { fameArticleUrls: fameSource.articleUrls }
      : {}),
    countries: enrichment?.countries ?? [],
    image: enrichment?.image,
    ...(event.backdrop ? { backdrop: true as const } : {}),
  };
}

export async function fetchEventsEnrichment(
  qids?: QidFilter,
  options: FetchStageOptions = {},
): Promise<void> {
  const rawDir = options.rawDir ?? DEFAULT_RAW_DIR;
  const client = options.client ?? createWikimediaClient();

  const curatedPath = path.join(rawDir, 'events-curated.raw.json');
  const curatedItems = validateCuratedEventsFile(
    JSON.parse(await readFile(curatedPath, 'utf8')),
  ).events;
  const selected = filterByQids(curatedItems, qids);

  // Conflict-group events use the stricter P580/P585 date priority so looser
  // P571/P575 claims cannot shift war start dates; other events use the
  // 10-property COALESCE list. Any fameSource QID not already in either set
  // piggybacks on the non-conflict batch (only sitelinks/articleUrls are read).
  const conflictIds = new Set<string>();
  const nonConflictIds = new Set<string>();
  for (const item of selected) {
    if (EVENT_CATEGORY_TO_GROUP[item.category] === 'conflicts') {
      conflictIds.add(item.id);
    } else {
      nonConflictIds.add(item.id);
    }
  }
  for (const item of selected) {
    if (
      item.fameSource &&
      !conflictIds.has(item.fameSource) &&
      !nonConflictIds.has(item.fameSource)
    ) {
      nonConflictIds.add(item.fameSource);
    }
  }

  const totalQueryIds = conflictIds.size + nonConflictIds.size;
  console.log(
    `Fetching sitelinks/article/country/image/name/tagline/date enrichment for ${totalQueryIds} curated events...`,
  );
  if (qids && totalQueryIds === 0) return;

  const enrichmentById = new Map<string, EnrichmentFields>();

  if (conflictIds.size > 0) {
    const result = await client.runBatchedSparqlQuery(
      [...conflictIds],
      (batch) => buildCuratedEnrichmentQuery(batch, CONFLICT_DATE_PROPERTIES),
    );
    for (const [id, fields] of reduceCuratedEnrichmentBindings(
      result.results.bindings,
    )) {
      enrichmentById.set(id, fields);
    }
  }

  if (nonConflictIds.size > 0) {
    const result = await client.runBatchedSparqlQuery(
      [...nonConflictIds],
      (batch) => buildCuratedEnrichmentQuery(batch, EVENT_DATE_PROPERTIES),
    );
    for (const [id, fields] of reduceCuratedEnrichmentBindings(
      result.results.bindings,
    )) {
      enrichmentById.set(id, fields);
    }
  }

  const enriched = selected.map((item) =>
    buildEnrichedEvent(item, enrichmentById),
  );

  const outputPath = path.join(rawDir, 'events-curated-enriched.raw.json');
  const merged = await mergeEnriched(
    outputPath,
    'events',
    curatedItems.map((item) => item.id),
    enriched,
    qids,
  );
  await writeFile(outputPath, JSON.stringify({ events: merged }, null, 2));
  console.log(`Wrote ${merged.length} enriched events to ${outputPath}`);
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const argv = process.argv.slice(2);
  const qids = parseQidsFlag(argv);
  fetchEventsEnrichment(qids, { client: createWikimediaClient() }).catch(
    (error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    },
  );
}
