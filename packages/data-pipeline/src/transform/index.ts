import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Region } from '@o-tempora/shared-types';
import type { EventCategory } from '../curated-categories.ts';
import { validateEnrichedEventsFile } from '../fetch/fetch-curated-enrichment.ts';
import {
  type PantheonPersonRow,
  parsePantheonCsv,
} from '../fetch/pantheon-row-shape.ts';
import { validateSparqlResultShape } from '../fetch/validate-sparql-result.ts';
import { extractWikidataQid } from '../fetch/wikimedia-client.ts';
import { correctPersonDates } from './person-date-corrections.ts';
import { rankByFameScore, scoreAndRankByHpi } from './score.ts';
import { regionTagsFor } from './tag-events.ts';
import {
  type PantheonPersonTags,
  tagPantheonPerson,
} from './tag-pantheon-person.ts';

// Display names come from Wikidata labels, so Pantheon’s name is excluded.
export type TaggedPerson = Omit<PantheonPersonRow, 'name'> &
  PantheonPersonTags & {
    name?: string;
    nameRu?: string;
    tagline?: string;
    taglineRu?: string;
    // Wikipedia lead-paragraph extract (fetch-wikipedia-extracts.ts); independent
    // of tagline, never a fallback for it. Absent never drops the row (only a
    // missing tagline does).
    description?: string;
    descriptionRu?: string;
    wikipediaUrl: string;
    image?: string;
    imageAttribution?: string;
  };

export interface TaggedEvent {
  id: string;
  label: string;
  labelRu?: string;
  article?: string;
  tagline?: string;
  taglineRu?: string;
  description?: string;
  descriptionRu?: string;
  year?: number;
  month?: number;
  endYear?: number;
  endMonth?: number;
  approximateDate?: true;
  endApproximateDate?: true;
  sitelinks: number;
  fameScore: number;
  category: EventCategory;
  regionTags: Region[];
  isBackdrop?: true;
  image?: string;
  imageAttribution?: string;
}

export const RAW_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'data',
  'raw',
);

function loadRaw(rawDir: string, fileName: string) {
  return validateSparqlResultShape(
    JSON.parse(fs.readFileSync(path.join(rawDir, fileName), 'utf8')),
  );
}

interface PersonEnrichment {
  name?: string;
  nameRu?: string;
  tagline?: string;
  taglineRu?: string;
  image?: string;
}

// Keyed by Wikidata QID from the tagline query's ?person binding. Also carries
// the P18 image URI and the English+Russian name/tagline the same query
// backfills (queries/taglines.ts); name replaces Pantheon's CSV `name` as the
// source of a person's display name. Every field is single-valued
// (FILTER(LANG=..) per language) except P18: a person with several image
// claims yields several binding rows, so the first value per person per field
// wins (as in fetchEventsEnrichment's merge) instead of the last row
// overwriting it.
function loadPeopleEnrichmentMap(
  rawDir: string,
): Map<string, PersonEnrichment> {
  const raw = loadRaw(rawDir, 'people-taglines.raw.json');
  const map = new Map<string, PersonEnrichment>();
  for (const row of raw.results.bindings) {
    const personUri = row.person?.value;
    if (!personUri) continue;
    const id = extractWikidataQid(personUri);
    if (!id) continue;
    const existing = map.get(id);
    map.set(id, {
      name: existing?.name ?? row.nameEn?.value,
      nameRu: existing?.nameRu ?? row.nameRu?.value,
      tagline: existing?.tagline ?? row.tagline?.value,
      taglineRu: existing?.taglineRu ?? row.taglineRu?.value,
      image: existing?.image ?? row.image?.value,
    });
  }
  return map;
}

// fetch-image-attribution.ts, fetch-pageviews.ts and
// fetch-wikipedia-extracts.ts each write one raw file per lane, keyed by
// Wikidata QID for People and by the curated row's id for Events. A missing
// id means that stage resolved nothing for this entity: image attribution and
// Wikipedia extract become absent fields, never a dropped row (only a missing
// `tagline` drops). Pageviews coerce to 0 at the call site, so score.ts's
// blend degrades to a sitelinks-only score (docs/adr/0010).
function loadRawRecord<T>(rawDir: string, fileName: string): Record<string, T> {
  return (
    (JSON.parse(fs.readFileSync(path.join(rawDir, fileName), 'utf8')) as
      | Record<string, T>
      | undefined) ?? {}
  );
}

export function transformPeople(rawDir = RAW_DIR): TaggedPerson[] {
  const csvPath = path.join(rawDir, 'people-pantheon.raw.csv');
  const rows = parsePantheonCsv(fs.readFileSync(csvPath, 'utf8')).map(
    correctPersonDates,
  );
  const enrichment = loadPeopleEnrichmentMap(rawDir);
  const imageAttribution = loadRawRecord<string>(
    rawDir,
    'people-image-attribution.raw.json',
  );
  const wikipediaExtracts = loadRawRecord<string>(
    rawDir,
    'people-wikipedia-extracts.raw.json',
  );
  const wikipediaExtractsRu = loadRawRecord<string>(
    rawDir,
    'people-wikipedia-extracts.ru.raw.json',
  );

  const tagged = rows.map((row) => ({
    ...row,
    ...tagPantheonPerson(row),
    name: enrichment.get(row.wdId)?.name,
    nameRu: enrichment.get(row.wdId)?.nameRu,
    tagline: enrichment.get(row.wdId)?.tagline,
    taglineRu: enrichment.get(row.wdId)?.taglineRu,
    description: wikipediaExtracts[row.wdId],
    descriptionRu: wikipediaExtractsRu[row.wdId],
    wikipediaUrl: `https://en.wikipedia.org/wiki/${row.slug}`,
    image: enrichment.get(row.wdId)?.image,
    imageAttribution: imageAttribution[row.wdId],
  }));

  return scoreAndRankByHpi(tagged);
}

// From the hand-curated, enriched events list (fetch-curated-enrichment.ts
// output), one row per event. A missing enriched `sitelinks` is coerced to 0
// so the row sorts last and buildEvents drops it explicitly. name/tagline/date
// are enrichment-sourced: label falls back to `""` (matching validateEventRow's
// `!row.label`) when no English label resolved.
export function transformEvents(rawDir = RAW_DIR): TaggedEvent[] {
  const enrichedPath = path.join(rawDir, 'events-curated-enriched.raw.json');
  const { events } = validateEnrichedEventsFile(
    JSON.parse(fs.readFileSync(enrichedPath, 'utf8')),
  );
  const imageAttribution = loadRawRecord<string>(
    rawDir,
    'events-image-attribution.raw.json',
  );
  const pageviews = loadRawRecord<number>(rawDir, 'events-pageviews.raw.json');
  const wikipediaExtracts = loadRawRecord<string>(
    rawDir,
    'events-wikipedia-extracts.raw.json',
  );
  const wikipediaExtractsRu = loadRawRecord<string>(
    rawDir,
    'events-wikipedia-extracts.ru.raw.json',
  );

  const tagged = events.map((event) => {
    const regionTags = regionTagsFor(event.countries);
    return {
      id: event.id,
      label: event.name ?? '',
      labelRu: event.nameRu,
      article: event.wikipediaUrl,
      tagline: event.tagline,
      taglineRu: event.taglineRu,
      description: wikipediaExtracts[event.id],
      descriptionRu: wikipediaExtractsRu[event.id],
      year: event.year,
      month: event.month,
      endYear: event.endYear,
      endMonth: event.endMonth,
      approximateDate: event.approximateDate,
      endApproximateDate: event.endApproximateDate,
      sitelinks: event.fameSitelinks ?? event.sitelinks ?? 0,
      pageviews: pageviews[event.id] ?? 0,
      category: event.category,
      regionTags,
      ...(event.backdrop ? { isBackdrop: true as const } : {}),
      image: event.image,
      imageAttribution: imageAttribution[event.id],
    };
  });

  return rankByFameScore(tagged);
}
