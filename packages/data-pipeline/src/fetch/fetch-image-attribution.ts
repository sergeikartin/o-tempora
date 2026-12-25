import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  validateEnrichedConflictsFile,
  validateEnrichedMilestonesFile,
} from './fetch-curated-enrichment.ts';
import { LANES, type Lane } from './lane.ts';
import {
  DEFAULT_RAW_DIR,
  filterByQids,
  type QidFilter,
  writeRecordFile,
} from './qid-filter.ts';
import { validateSparqlResultShape } from './validate-sparql-result.ts';
import {
  type CommonsImageInfo,
  createWikimediaClient,
  extractWikidataQid,
  type FetchStageOptions,
  type WikimediaClient,
} from './wikimedia-client.ts';

// MediaWiki caps title batches at 50 for unauthenticated callers.
const BATCH_SIZE = 50;
const BATCH_DELAY_MS = 500;

interface ImageEntry {
  id: string;
  imageUri: string;
}

// Wikidata supplies a Special:FilePath URI. Commons imageinfo expects the
// decoded filename with a File: prefix.
export function extractCommonsFileTitle(imageUri: string): string | undefined {
  let pathname: string;
  try {
    pathname = new URL(imageUri).pathname;
  } catch {
    return undefined;
  }
  const fileName = decodeURIComponent(pathname.split('/').pop() ?? '');
  return fileName ? `File:${fileName}` : undefined;
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]*>/g, '').trim();
}

// Commons supplies these credits as HTML fragments. Strip tags for plain-text
// display.
export function buildAttributionDisplayString(
  info: CommonsImageInfo,
): string | undefined {
  const meta = info.extmetadata;
  if (meta?.AttributionRequired?.value !== 'true') return undefined;
  const credit = meta.Artist?.value ?? meta.Credit?.value;
  if (!credit) return undefined;
  const plainCredit = stripHtml(credit);
  return plainCredit ? `${plainCredit}, via Wikimedia Commons` : undefined;
}

// Key credits by entity ID because multiple entities can share one Commons
// file. Missing credits can also mean Commons metadata was unavailable.
async function fetchCommonsAttributions(
  entries: readonly ImageEntry[],
  client: WikimediaClient,
): Promise<Map<string, string>> {
  const titleToIds = new Map<string, string[]>();
  for (const entry of entries) {
    const title = extractCommonsFileTitle(entry.imageUri);
    if (!title) continue;
    const ids = titleToIds.get(title);
    if (ids) ids.push(entry.id);
    else titleToIds.set(title, [entry.id]);
  }
  const titles = [...titleToIds.keys()];

  const attributionById = new Map<string, string>();

  for (let i = 0; i < titles.length; i += BATCH_SIZE) {
    const batch = titles.slice(i, i + BATCH_SIZE);
    const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
    try {
      const response = await client.fetchCommonsImageInfo(batch);
      const pages = response.query?.pages ?? [];
      let resolved = 0;
      for (const page of pages) {
        if (!page.title || page.missing) continue;
        const info = page.imageinfo?.[0];
        if (!info) continue;
        const display = buildAttributionDisplayString(info);
        if (!display) continue;
        for (const id of titleToIds.get(page.title) ?? []) {
          attributionById.set(id, display);
          resolved += 1;
        }
      }
      console.log(
        `    batch ${batchNumber}: +${resolved} attributions (total ${attributionById.size})`,
      );
    } catch (error) {
      console.warn(
        `    batch ${batchNumber}: failed (${(error as Error).message}); skipping.`,
      );
    }
    if (i + BATCH_SIZE < titles.length) await client.sleep(BATCH_DELAY_MS);
  }

  return attributionById;
}

async function loadPeopleImageEntries(rawDir: string): Promise<ImageEntry[]> {
  const taglinesRaw = validateSparqlResultShape(
    JSON.parse(
      await readFile(path.join(rawDir, 'people-taglines.raw.json'), 'utf8'),
    ),
  );
  return taglinesRaw.results.bindings
    .map((row) => {
      const personUri = row.person?.value;
      const imageUri = row.image?.value;
      const id = personUri ? extractWikidataQid(personUri) : undefined;
      return id && imageUri ? { id, imageUri } : undefined;
    })
    .filter((entry): entry is ImageEntry => entry !== undefined);
}

async function loadConflictsImageEntries(
  rawDir: string,
): Promise<ImageEntry[]> {
  const enrichedConflicts = validateEnrichedConflictsFile(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'conflicts-curated-enriched.raw.json'),
        'utf8',
      ),
    ),
  );
  return enrichedConflicts.conflicts
    .filter((conflict): conflict is typeof conflict & { image: string } =>
      Boolean(conflict.image),
    )
    .map((conflict) => ({ id: conflict.id, imageUri: conflict.image }));
}

async function loadMilestonesImageEntries(
  rawDir: string,
): Promise<ImageEntry[]> {
  const enrichedMilestones = validateEnrichedMilestonesFile(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'milestones-curated-enriched.raw.json'),
        'utf8',
      ),
    ),
  );
  return enrichedMilestones.milestones
    .filter((milestone): milestone is typeof milestone & { image: string } =>
      Boolean(milestone.image),
    )
    .map((milestone) => ({ id: milestone.id, imageUri: milestone.image }));
}

const LOAD_IMAGE_ENTRIES: Record<
  Lane,
  (rawDir: string) => Promise<ImageEntry[]>
> = {
  people: loadPeopleImageEntries,
  conflicts: loadConflictsImageEntries,
  milestones: loadMilestonesImageEntries,
};

export async function fetchImageAttribution(
  lane?: Lane,
  qids?: QidFilter,
  options: FetchStageOptions = {},
): Promise<void> {
  const rawDir = options.rawDir ?? DEFAULT_RAW_DIR;
  const client = options.client ?? createWikimediaClient();
  const lanes = lane ? [lane] : LANES;

  await Promise.all(
    lanes.map(async (l) => {
      const entries = filterByQids(await LOAD_IMAGE_ENTRIES[l](rawDir), qids);
      if (qids && entries.length === 0) return;
      console.log(
        `Fetching Commons attribution for ${entries.length} ${l} images...`,
      );
      const attribution = await fetchCommonsAttributions(entries, client);
      const outputPath = path.join(rawDir, `${l}-image-attribution.raw.json`);
      await writeRecordFile(outputPath, attribution, qids);
      console.log(
        `Wrote ${attribution.size} ${l} attributions to ${outputPath}`,
      );
    }),
  );
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  fetchImageAttribution().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
