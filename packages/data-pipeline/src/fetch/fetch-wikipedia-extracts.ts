import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  validateEnrichedConflictsFile,
  validateEnrichedMilestonesFile,
} from './fetch-curated-enrichment.ts';
import { LANES, type Lane } from './lane.ts';
import { parsePantheonCsv } from './pantheon-row-shape.ts';
import {
  DEFAULT_RAW_DIR,
  filterByQids,
  type QidFilter,
  writeRecordFile,
} from './qid-filter.ts';
import { MIN_HPI } from './queries/min-hpi.ts';
import { validateSparqlResultShape } from './validate-sparql-result.ts';
import {
  createWikimediaClient,
  extractWikidataQid,
  extractWikipediaArticleTitle,
  type FetchStageOptions,
  type WikimediaClient,
  type WikipediaLanguage,
  type WikipediaSummaryResponse,
} from './wikimedia-client.ts';

// Wikimedia's REST summary API has no batch form and asks for a gentler pace
// than Commons/Pageviews' 50-wide bursts, so pace sequentially at ~2/sec.
const REQUEST_DELAY_MS = 500;

// Strips stray Unicode control (Cc) and format (Cf) characters (e.g. U+200E
// left-to-right marks in Wikipedia extracts) that .trim() leaves intact.
const CONTROL_AND_FORMAT_CHARS = /[\p{Cc}\p{Cf}]/gu;

// A disambiguation page's extract is a list-page blurb, not prose; empty or
// whitespace-only extracts after stripping control chars also count as absent.
export function cleanExtract(
  summary: WikipediaSummaryResponse | undefined,
): string | undefined {
  if (!summary || summary.type === 'disambiguation' || !summary.extract)
    return undefined;
  const cleaned = summary.extract.replace(CONTROL_AND_FORMAT_CHARS, '').trim();
  return cleaned || undefined;
}

interface WikipediaExtractEntry {
  id: string;
  title: string;
}

// Resolves a Wikipedia lead-paragraph extract per entry id, deduping shared
// titles so each title is fetched once. A single entry failure is logged and
// skipped without aborting the run.
async function fetchExtractsForEntries(
  entries: readonly WikipediaExtractEntry[],
  lang: WikipediaLanguage,
  client: WikimediaClient,
): Promise<Map<string, string>> {
  const titleToIds = new Map<string, string[]>();
  for (const entry of entries) {
    const ids = titleToIds.get(entry.title);
    if (ids) ids.push(entry.id);
    else titleToIds.set(entry.title, [entry.id]);
  }
  const titles = [...titleToIds.keys()];

  const extractById = new Map<string, string>();

  for (const [i, title] of titles.entries()) {
    try {
      const summary = await client.fetchWikipediaSummary(title, lang);
      const cleaned = cleanExtract(summary);
      if (cleaned) {
        for (const id of titleToIds.get(title) ?? [])
          extractById.set(id, cleaned);
      }
    } catch (error) {
      console.warn(
        `    extract fetch failed for "${title}": ${(error as Error).message}; skipping.`,
      );
    }
    if ((i + 1) % 200 === 0) {
      console.log(
        `    ${i + 1}/${titles.length} titles processed (${extractById.size} extracts resolved)`,
      );
    }
    if (i < titles.length - 1) await client.sleep(REQUEST_DELAY_MS);
  }

  return extractById;
}

// People's English article title is Pantheon's `slug` column, filtered to
// MIN_HPI since lower never survives Score.
async function loadPeopleEntries(
  rawDir: string,
): Promise<WikipediaExtractEntry[]> {
  const csvPath = path.join(rawDir, 'people-pantheon.raw.csv');
  const rows = parsePantheonCsv(await readFile(csvPath, 'utf8'));
  const seen = new Set<string>();
  const entries: WikipediaExtractEntry[] = [];
  for (const row of rows) {
    if (row.hpi < MIN_HPI || seen.has(row.wdId)) continue;
    seen.add(row.wdId);
    entries.push({ id: row.wdId, title: row.slug });
  }
  return entries;
}

async function loadConflictsEntries(
  rawDir: string,
): Promise<WikipediaExtractEntry[]> {
  const enrichedPath = path.join(rawDir, 'conflicts-curated-enriched.raw.json');
  const { conflicts } = validateEnrichedConflictsFile(
    JSON.parse(await readFile(enrichedPath, 'utf8')),
  );
  const entries: WikipediaExtractEntry[] = [];
  for (const conflict of conflicts) {
    if (!conflict.wikipediaUrl) continue;
    const title = extractWikipediaArticleTitle(conflict.wikipediaUrl);
    if (title) entries.push({ id: conflict.id, title });
  }
  return entries;
}

async function loadMilestonesEntries(
  rawDir: string,
): Promise<WikipediaExtractEntry[]> {
  const enrichedPath = path.join(
    rawDir,
    'milestones-curated-enriched.raw.json',
  );
  const { milestones } = validateEnrichedMilestonesFile(
    JSON.parse(await readFile(enrichedPath, 'utf8')),
  );
  const entries: WikipediaExtractEntry[] = [];
  for (const milestone of milestones) {
    if (!milestone.wikipediaUrl) continue;
    const title = extractWikipediaArticleTitle(milestone.wikipediaUrl);
    if (title) entries.push({ id: milestone.id, title });
  }
  return entries;
}

const LOAD_EXTRACT_ENTRIES: Record<
  Lane,
  (rawDir: string) => Promise<WikipediaExtractEntry[]>
> = {
  people: loadPeopleEntries,
  conflicts: loadConflictsEntries,
  milestones: loadMilestonesEntries,
};

// Pantheon supplies only an English article slug, so Russian titles come from
// Wikidata.
async function loadPeopleEntriesRu(
  rawDir: string,
): Promise<WikipediaExtractEntry[]> {
  const raw = validateSparqlResultShape(
    JSON.parse(
      await readFile(path.join(rawDir, 'people-taglines.raw.json'), 'utf8'),
    ),
  );
  const seen = new Set<string>();
  const entries: WikipediaExtractEntry[] = [];
  for (const row of raw.results.bindings) {
    const personUri = row.person?.value;
    const articleUrl = row.articleRu?.value;
    if (!personUri || !articleUrl) continue;
    const id = extractWikidataQid(personUri);
    if (!id || seen.has(id)) continue;
    const title = extractWikipediaArticleTitle(articleUrl);
    if (!title) continue;
    seen.add(id);
    entries.push({ id, title });
  }
  return entries;
}

async function loadConflictsEntriesRu(
  rawDir: string,
): Promise<WikipediaExtractEntry[]> {
  const enrichedPath = path.join(rawDir, 'conflicts-curated-enriched.raw.json');
  const { conflicts } = validateEnrichedConflictsFile(
    JSON.parse(await readFile(enrichedPath, 'utf8')),
  );
  const entries: WikipediaExtractEntry[] = [];
  for (const conflict of conflicts) {
    const articleUrlRu = conflict.articleUrls.ru;
    if (!articleUrlRu) continue;
    const title = extractWikipediaArticleTitle(articleUrlRu);
    if (title) entries.push({ id: conflict.id, title });
  }
  return entries;
}

async function loadMilestonesEntriesRu(
  rawDir: string,
): Promise<WikipediaExtractEntry[]> {
  const enrichedPath = path.join(
    rawDir,
    'milestones-curated-enriched.raw.json',
  );
  const { milestones } = validateEnrichedMilestonesFile(
    JSON.parse(await readFile(enrichedPath, 'utf8')),
  );
  const entries: WikipediaExtractEntry[] = [];
  for (const milestone of milestones) {
    const articleUrlRu = milestone.articleUrls.ru;
    if (!articleUrlRu) continue;
    const title = extractWikipediaArticleTitle(articleUrlRu);
    if (title) entries.push({ id: milestone.id, title });
  }
  return entries;
}

const LOAD_EXTRACT_ENTRIES_RU: Record<
  Lane,
  (rawDir: string) => Promise<WikipediaExtractEntry[]>
> = {
  people: loadPeopleEntriesRu,
  conflicts: loadConflictsEntriesRu,
  milestones: loadMilestonesEntriesRu,
};

// Runs one language's extract pass across the given lanes: prefix each id with
// its lane, merge, split back apart so all requested titles are paced in one
// sequential sweep.
async function runExtractPass(
  lanes: readonly Lane[],
  loadEntries: Record<
    Lane,
    (rawDir: string) => Promise<WikipediaExtractEntry[]>
  >,
  lang: WikipediaLanguage,
  fileSuffix: string,
  qids: QidFilter,
  rawDir: string,
  client: WikimediaClient,
): Promise<void> {
  const entriesByLane = new Map(
    await Promise.all(
      lanes.map(
        async (l) =>
          [l, filterByQids(await loadEntries[l](rawDir), qids)] as const,
      ),
    ),
  );

  console.log(
    `Fetching ${lang} Wikipedia extracts for ${lanes
      .map((l) => `${entriesByLane.get(l)?.length ?? 0} ${l}`)
      .join(' + ')} (paced ~2/sec, this takes a while)...`,
  );

  const allEntries = lanes.flatMap((l) =>
    (entriesByLane.get(l) ?? []).map((entry) => ({
      ...entry,
      id: `${l}:${entry.id}`,
    })),
  );

  const extractByPrefixedId = await fetchExtractsForEntries(
    allEntries,
    lang,
    client,
  );

  const extractsByLane = new Map<Lane, Map<string, string>>(
    lanes.map((l) => [l, new Map()]),
  );
  for (const [prefixedId, extract] of extractByPrefixedId) {
    const [laneName, ...rest] = prefixedId.split(':');
    const id = rest.join(':');
    extractsByLane.get(laneName as Lane)?.set(id, extract);
  }

  await Promise.all(
    lanes.map(async (l) => {
      const extracts = extractsByLane.get(l) ?? new Map<string, string>();
      const outputPath = path.join(
        rawDir,
        `${l}-wikipedia-extracts${fileSuffix}.raw.json`,
      );
      await writeRecordFile(outputPath, extracts, qids);
      console.log(
        `Wrote ${extracts.size} ${l} ${lang} extracts to ${outputPath}`,
      );
    }),
  );
}

// Pace requests across all requested lanes and both languages together.
// Concurrent fetch runs would each pace independently and exceed the rate.
export async function fetchWikipediaExtracts(
  lane?: Lane,
  qids?: QidFilter,
  options: FetchStageOptions = {},
): Promise<void> {
  const rawDir = options.rawDir ?? DEFAULT_RAW_DIR;
  const client = options.client ?? createWikimediaClient();
  const lanes: readonly Lane[] = lane ? [lane] : LANES;
  await runExtractPass(
    lanes,
    LOAD_EXTRACT_ENTRIES,
    'en',
    '',
    qids,
    rawDir,
    client,
  );
  await runExtractPass(
    lanes,
    LOAD_EXTRACT_ENTRIES_RU,
    'ru',
    '.ru',
    qids,
    rawDir,
    client,
  );
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  fetchWikipediaExtracts().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
