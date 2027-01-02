import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CONFLICT_CATEGORIES,
  type ConflictCategory,
  MILESTONE_CATEGORIES,
  type MilestoneCategory,
} from '../curated-categories.ts';
import {
  isApproximatePrecision,
  parseIsoYear,
  parseMonthIfKnown,
} from '../transform/wikidata-date.ts';
import { type Lane, parseLaneFlag } from './lane.ts';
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
  MILESTONE_DATE_PROPERTIES,
} from './queries/curated-enrichment.ts';
import type { SparqlBinding } from './sparql-result-shape.ts';
import {
  createWikimediaClient,
  extractWikidataQid,
  type FetchStageOptions,
} from './wikimedia-client.ts';

export type CuratedLane = Exclude<Lane, 'people'>;

export interface LocalizedText {
  en: string;
  ru: string;
}

export interface CuratedConflict {
  id: string;
  // For curator reference. Display names come from Wikidata unless overridden.
  name: string;
  category: ConflictCategory;
  // Optional English/Russian label override replacing Wikidata labels.
  displayName?: LocalizedText;
  // Optional English/Russian tagline override replacing Wikidata descriptions.
  tagline?: LocalizedText;
  // Optional date override replacing all resolved Wikidata date fields together
  // (mirrors CuratedMilestone.date).
  date?: DateOverride;
}

interface CuratedConflictsFile {
  conflicts: CuratedConflict[];
}

export interface DateOverride {
  year: number;
  month?: number;
  endYear?: number;
  endMonth?: number;
  // Marks the overridden date as a scholarly estimate; the UI prefixes it
  // with "ca.".
  approximate?: boolean;
}

export interface CuratedMilestone {
  id: string;
  // For curator reference. Output uses the Wikidata label or displayName.
  name: string;
  category: MilestoneCategory;
  // Use when Wikidata names the artifact rather than the Milestone it represents.
  displayName?: LocalizedText;
  // Borrow Fame Score inputs from the concept a Milestone introduced.
  fameSource?: string;
  // The override replaces the whole date. Omitting endYear yields a point even
  // if Wikidata supplies an end date.
  date?: DateOverride;
}

interface CuratedMilestonesFile {
  milestones: CuratedMilestone[];
}

interface EnrichedBase {
  id: string;
  name?: string;
  nameRu?: string;
  sitelinks?: number;
  wikipediaUrl?: string;
  // Wikipedia article URL per pageviews-basket language, stored verbatim (like
  // `image`; the reader extracts the title), keyed by language code. A missing
  // key means no sitelink in that language: fetch-pageviews.ts counts 0
  // pageviews, with no redirect resolution (docs/adr/0010).
  articleUrls: Partial<Record<PageviewsLanguage, string>>;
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
}

export interface EnrichedConflict extends EnrichedBase {
  category: ConflictCategory;
}

export interface EnrichedMilestone extends EnrichedBase {
  category: MilestoneCategory;
  fameSitelinks?: number;
  fameArticleUrls?: Partial<Record<PageviewsLanguage, string>>;
}

type EnrichmentFields = Omit<EnrichedBase, 'id'>;

type EnrichedDate = Pick<
  EnrichedBase,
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

function isCuratedConflict(value: unknown): value is CuratedConflict {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.category === 'string' &&
    (CONFLICT_CATEGORIES as readonly string[]).includes(candidate.category) &&
    (candidate.displayName === undefined ||
      isLocalizedText(candidate.displayName)) &&
    (candidate.tagline === undefined || isLocalizedText(candidate.tagline)) &&
    (candidate.date === undefined || isDateOverride(candidate.date))
  );
}

export function validateCuratedConflictsFile(
  data: unknown,
): CuratedConflictsFile {
  const conflicts = (data as Record<string, unknown> | null)?.conflicts;
  if (!Array.isArray(conflicts) || !conflicts.every(isCuratedConflict)) {
    throw new Error(
      'conflicts-curated.raw.json is missing a valid conflicts array.',
    );
  }
  return { conflicts };
}

function isCuratedMilestone(value: unknown): value is CuratedMilestone {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.category === 'string' &&
    (MILESTONE_CATEGORIES as readonly string[]).includes(candidate.category) &&
    (candidate.displayName === undefined ||
      isLocalizedText(candidate.displayName)) &&
    (candidate.fameSource === undefined ||
      typeof candidate.fameSource === 'string') &&
    (candidate.date === undefined || isDateOverride(candidate.date))
  );
}

function validateCuratedMilestonesFile(data: unknown): CuratedMilestonesFile {
  const milestones = (data as Record<string, unknown> | null)?.milestones;
  if (!Array.isArray(milestones) || !milestones.every(isCuratedMilestone)) {
    throw new Error(
      'milestones-curated.raw.json is missing a valid milestones array.',
    );
  }
  return { milestones };
}

function isEnrichedBase(candidate: Record<string, unknown>): boolean {
  return (
    typeof candidate.id === 'string' &&
    (candidate.name === undefined || typeof candidate.name === 'string') &&
    (candidate.nameRu === undefined || typeof candidate.nameRu === 'string') &&
    (candidate.sitelinks === undefined ||
      typeof candidate.sitelinks === 'number') &&
    (candidate.wikipediaUrl === undefined ||
      typeof candidate.wikipediaUrl === 'string') &&
    isArticleUrlsRecord(candidate.articleUrls) &&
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
    (candidate.endMonth === undefined || typeof candidate.endMonth === 'number')
  );
}

function isEnrichedConflict(value: unknown): value is EnrichedConflict {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    isEnrichedBase(candidate) &&
    typeof candidate.category === 'string' &&
    (CONFLICT_CATEGORIES as readonly string[]).includes(candidate.category)
  );
}

export function validateEnrichedConflictsFile(data: unknown): {
  conflicts: EnrichedConflict[];
} {
  const conflicts = (data as Record<string, unknown> | null)?.conflicts;
  if (!Array.isArray(conflicts) || !conflicts.every(isEnrichedConflict)) {
    throw new Error(
      'conflicts-curated-enriched.raw.json is missing a valid conflicts array.',
    );
  }
  return { conflicts };
}

function isEnrichedMilestone(value: unknown): value is EnrichedMilestone {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    isEnrichedBase(candidate) &&
    typeof candidate.category === 'string' &&
    (MILESTONE_CATEGORIES as readonly string[]).includes(candidate.category) &&
    (candidate.fameSitelinks === undefined ||
      typeof candidate.fameSitelinks === 'number') &&
    (candidate.fameArticleUrls === undefined ||
      isArticleUrlsRecord(candidate.fameArticleUrls))
  );
}

export function validateEnrichedMilestonesFile(data: unknown): {
  milestones: EnrichedMilestone[];
} {
  const milestones = (data as Record<string, unknown> | null)?.milestones;
  if (!Array.isArray(milestones) || !milestones.every(isEnrichedMilestone)) {
    throw new Error(
      'milestones-curated-enriched.raw.json is missing a valid milestones array.',
    );
  }
  return { milestones };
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

interface CuratedLaneConfig<
  TCurated extends { id: string },
  TEnriched extends { id: string },
> {
  lane: CuratedLane;
  dateProperties: readonly string[];
  validateCurated: (data: unknown) => TCurated[];
  collectQueryIds: (selected: readonly TCurated[]) => string[];
  buildEnriched: (
    item: TCurated,
    enrichmentById: ReadonlyMap<string, EnrichmentFields>,
  ) => TEnriched;
}

const CONFLICTS_CONFIG: CuratedLaneConfig<CuratedConflict, EnrichedConflict> = {
  lane: 'conflicts',
  dateProperties: CONFLICT_DATE_PROPERTIES,
  validateCurated: (data) => validateCuratedConflictsFile(data).conflicts,
  collectQueryIds: (selected) => selected.map((conflict) => conflict.id),
  buildEnriched: (conflict, enrichmentById) => {
    const enrichment = enrichmentById.get(conflict.id);
    const date = resolveDate(conflict.date, enrichment);
    return {
      id: conflict.id,
      name: conflict.displayName?.en ?? enrichment?.name,
      nameRu: conflict.displayName?.ru ?? enrichment?.nameRu,
      category: conflict.category,
      sitelinks: enrichment?.sitelinks,
      wikipediaUrl: enrichment?.wikipediaUrl,
      articleUrls: enrichment?.articleUrls ?? {},
      countries: enrichment?.countries ?? [],
      image: enrichment?.image,
      tagline: conflict.tagline?.en ?? enrichment?.tagline,
      taglineRu: conflict.tagline?.ru ?? enrichment?.taglineRu,
      ...date,
    };
  },
};

const MILESTONES_CONFIG: CuratedLaneConfig<
  CuratedMilestone,
  EnrichedMilestone
> = {
  lane: 'milestones',
  dateProperties: MILESTONE_DATE_PROPERTIES,
  validateCurated: (data) => validateCuratedMilestonesFile(data).milestones,
  collectQueryIds: (selected) => [
    ...new Set([
      ...selected.map((milestone) => milestone.id),
      ...selected.flatMap((milestone) =>
        milestone.fameSource ? [milestone.fameSource] : [],
      ),
    ]),
  ],
  buildEnriched: (milestone, enrichmentById) => {
    const enrichment = enrichmentById.get(milestone.id);
    const fameSource = milestone.fameSource
      ? enrichmentById.get(milestone.fameSource)
      : undefined;
    const date = resolveDate(milestone.date, enrichment);
    return {
      id: milestone.id,
      name: milestone.displayName?.en ?? enrichment?.name,
      nameRu: milestone.displayName?.ru ?? enrichment?.nameRu,
      category: milestone.category,
      ...date,
      tagline: enrichment?.tagline,
      taglineRu: enrichment?.taglineRu,
      sitelinks: enrichment?.sitelinks,
      wikipediaUrl: enrichment?.wikipediaUrl,
      articleUrls: enrichment?.articleUrls ?? {},
      fameSitelinks: fameSource?.sitelinks,
      fameArticleUrls: fameSource?.articleUrls,
      countries: enrichment?.countries ?? [],
      image: enrichment?.image,
    };
  },
};

async function runCuratedEnrichment<
  TCurated extends { id: string },
  TEnriched extends { id: string },
>(
  config: CuratedLaneConfig<TCurated, TEnriched>,
  qids?: QidFilter,
  options: FetchStageOptions = {},
): Promise<void> {
  const rawDir = options.rawDir ?? DEFAULT_RAW_DIR;
  const client = options.client ?? createWikimediaClient();

  const curatedPath = path.join(rawDir, `${config.lane}-curated.raw.json`);
  const curatedItems = config.validateCurated(
    JSON.parse(await readFile(curatedPath, 'utf8')),
  );
  const selected = filterByQids(curatedItems, qids);
  const ids = config.collectQueryIds(selected);

  console.log(
    `Fetching sitelinks/article/country/image/name/tagline/date enrichment for ${ids.length} curated ${config.lane}...`,
  );
  if (qids && ids.length === 0) return;

  const result = await client.runBatchedSparqlQuery(ids, (batch) =>
    buildCuratedEnrichmentQuery(batch, config.dateProperties),
  );
  const enrichmentById = reduceCuratedEnrichmentBindings(
    result.results.bindings,
  );
  const enriched = selected.map((item) =>
    config.buildEnriched(item, enrichmentById),
  );

  const outputPath = path.join(
    rawDir,
    `${config.lane}-curated-enriched.raw.json`,
  );
  const merged = await mergeEnriched(
    outputPath,
    config.lane,
    curatedItems.map((item) => item.id),
    enriched,
    qids,
  );
  await writeFile(
    outputPath,
    JSON.stringify({ [config.lane]: merged }, null, 2),
  );
  console.log(
    `Wrote ${merged.length} enriched ${config.lane} to ${outputPath}`,
  );
}

export async function fetchCuratedEnrichment(
  lane: CuratedLane,
  qids?: QidFilter,
  options?: FetchStageOptions,
): Promise<void> {
  if (lane === 'conflicts') {
    await runCuratedEnrichment(CONFLICTS_CONFIG, qids, options);
  } else {
    await runCuratedEnrichment(MILESTONES_CONFIG, qids, options);
  }
}

export function fetchConflictsEnrichment(
  qids?: QidFilter,
  options?: FetchStageOptions,
): Promise<void> {
  return fetchCuratedEnrichment('conflicts', qids, options);
}

export function fetchMilestonesEnrichment(
  qids?: QidFilter,
  options?: FetchStageOptions,
): Promise<void> {
  return fetchCuratedEnrichment('milestones', qids, options);
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const argv = process.argv.slice(2);
  const lane = parseLaneFlag(argv);
  const qids = parseQidsFlag(argv);
  if (lane === 'people') {
    console.error('Curated enrichment supports only conflicts or milestones.');
    process.exitCode = 1;
  } else {
    const lanes: CuratedLane[] = lane ? [lane] : ['conflicts', 'milestones'];
    (async () => {
      const client = createWikimediaClient();
      for (const l of lanes) {
        await fetchCuratedEnrichment(l, qids, { client });
      }
    })().catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    });
  }
}
