import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateEnrichedEventsFile } from './fetch-curated-enrichment.ts';
import {
  PAGEVIEWS_LANGUAGES,
  type PageviewsLanguage,
} from './pageviews-languages.ts';
import {
  DEFAULT_RAW_DIR,
  filterByQids,
  type QidFilter,
  writeRecordFile,
} from './qid-filter.ts';
import {
  createWikimediaClient,
  extractWikipediaArticleTitle,
  type FetchStageOptions,
  type WikimediaClient,
} from './wikimedia-client.ts';

// The Pageviews API takes one article per request, so pace groups of requests.
const BATCH_SIZE = 50;
const BATCH_DELAY_MS = 500;

export interface PageviewsWindow {
  startYYYYMM01: string;
  endYYYYMM01: string;
}

export interface FetchPageviewsOptions extends FetchStageOptions {
  window?: PageviewsWindow;
}

interface PageviewsEntry {
  id: string;
  articleUrls: Partial<Record<PageviewsLanguage, string>>;
}

export function trailingFourYearWindow(
  now: Date = new Date(),
): PageviewsWindow {
  const lastCompletedYear = now.getUTCFullYear() - 1;
  const startYear = lastCompletedYear - 3;
  return {
    startYYYYMM01: `${startYear}0101`,
    endYYYYMM01: `${lastCompletedYear}1201`,
  };
}

function projectFor(lang: PageviewsLanguage): string {
  return `${lang}.wikipedia`;
}

// A missing article or failed request contributes zero for that language so
// one lookup failure cannot drop the entity from the score.
async function fetchPageviewsForEntries(
  entries: readonly PageviewsEntry[],
  window: PageviewsWindow,
  client: WikimediaClient,
): Promise<Map<string, number>> {
  const calls: Array<{ id: string; lang: PageviewsLanguage; title: string }> =
    [];
  for (const entry of entries) {
    for (const lang of PAGEVIEWS_LANGUAGES) {
      const url = entry.articleUrls[lang];
      if (!url) continue;
      const title = extractWikipediaArticleTitle(url);
      if (!title) continue;
      calls.push({ id: entry.id, lang, title });
    }
  }

  const totals = new Map<string, number>();

  for (let i = 0; i < calls.length; i += BATCH_SIZE) {
    const batch = calls.slice(i, i + BATCH_SIZE);
    const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
    const results = await Promise.allSettled(
      batch.map((call) =>
        client.fetchArticlePageviews(
          projectFor(call.lang),
          call.title,
          window.startYYYYMM01,
          window.endYYYYMM01,
        ),
      ),
    );

    let resolved = 0;
    results.forEach((result, index) => {
      const call = batch[index];
      if (!call) return;
      if (result.status === 'fulfilled') {
        totals.set(call.id, (totals.get(call.id) ?? 0) + result.value);
        resolved += 1;
      } else {
        console.warn(
          `    pageviews call failed for ${call.id} (${call.lang}): ${(result.reason as Error).message}; treating as 0.`,
        );
      }
    });
    console.log(
      `    batch ${batchNumber}: ${resolved}/${batch.length} pageviews calls resolved`,
    );
    if (i + BATCH_SIZE < calls.length) await client.sleep(BATCH_DELAY_MS);
  }

  return totals;
}

async function loadEventsPageviewsEntries(
  rawDir: string,
): Promise<PageviewsEntry[]> {
  const enrichedEvents = validateEnrichedEventsFile(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'events-curated-enriched.raw.json'),
        'utf8',
      ),
    ),
  );
  return enrichedEvents.events.map((event) => ({
    id: event.id,
    articleUrls: event.fameArticleUrls ?? event.articleUrls,
  }));
}

// Reads the enriched Events raw file and, for every curated event, sums
// trailing-4-year monthly Wikimedia pageviews across the fixed 7-language
// basket: the data-acquisition half of the fameScore blend (docs/adr/0010).
// People has no pageviews stage (Pantheon HPI is used directly).
export async function fetchPageviews(
  qids?: QidFilter,
  options: FetchPageviewsOptions = {},
): Promise<void> {
  const rawDir = options.rawDir ?? DEFAULT_RAW_DIR;
  const client = options.client ?? createWikimediaClient();
  const window = options.window ?? trailingFourYearWindow();

  const entries = filterByQids(await loadEventsPageviewsEntries(rawDir), qids);
  if (qids && entries.length === 0) return;
  console.log(
    `Fetching trailing-4-year pageviews for ${entries.length} curated events...`,
  );
  const pageviews = await fetchPageviewsForEntries(entries, window, client);
  const outputPath = path.join(rawDir, 'events-pageviews.raw.json');
  await writeRecordFile(outputPath, pageviews, qids);
  console.log(
    `Wrote ${pageviews.size} events pageview totals to ${outputPath}`,
  );
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  fetchPageviews().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
