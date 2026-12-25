import type { SparqlResults } from './sparql-result-shape.ts';
import { validateSparqlResultShape } from './validate-sparql-result.ts';

// Wikimedia asks all API traffic to self-identify; unidentified or generic
// User-Agents are more likely to be throttled.
const USER_AGENT =
  'o-tempora-data-pipeline/0.1 (personal project; contact sergei.kartin@gmail.com)';

const SPARQL_ENDPOINT = 'https://query.wikidata.org/sparql';
const COMMONS_ENDPOINT = 'https://commons.wikimedia.org/w/api.php';
const PAGEVIEWS_ENDPOINT =
  'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article';

const MAX_RETRIES = 3;
// 502/503/504 are documented ambient Wikimedia/WDQS instability (e.g.
// Blazegraph deadlocks), not request errors; retry with exponential backoff.
const RETRYABLE_SERVER_ERROR_STATUSES = new Set([502, 503, 504]);
const BACKOFF_BASE_MS = 2_000;

// WDQS's hard query deadline is 60s; fire our timeout just under it so we can
// log/retry cleanly. Indexed REST/MediaWiki reads use a shorter 30s timeout.
const SPARQL_TIMEOUT_MS = 55_000;
const REST_TIMEOUT_MS = 30_000;

// Kept well under any practical VALUES-clause size limit; bounds per-request
// WDQS cost with a courtesy pause between batches.
const SPARQL_BATCH_SIZE = 50;
const SPARQL_BATCH_DELAY_MS = 500;

export type WikipediaLanguage = 'en' | 'ru';

export interface WikipediaSummaryResponse {
  // "standard" for a normal article; "disambiguation" for a disambiguation
  // page (treated by extract fetching as no extract available).
  type?: string;
  extract?: string;
}

export interface CommonsExtMetadataField {
  value: string;
}

export interface CommonsImageInfo {
  extmetadata?: {
    LicenseShortName?: CommonsExtMetadataField;
    AttributionRequired?: CommonsExtMetadataField;
    Artist?: CommonsExtMetadataField;
    Credit?: CommonsExtMetadataField;
  };
}

export interface CommonsPage {
  title?: string;
  missing?: boolean;
  imageinfo?: CommonsImageInfo[];
}

// `formatversion=2` makes `query.pages` a plain array rather than the legacy
// pageid-keyed object.
export interface CommonsImageInfoResponse {
  query?: { pages?: CommonsPage[] };
}

interface PageviewsPerArticleItem {
  views: number;
}

interface PageviewsPerArticleResponse {
  items?: PageviewsPerArticleItem[];
}

export interface WikimediaClientOptions {
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export interface WikimediaClient {
  runSparqlQuery(query: string): Promise<SparqlResults>;
  runBatchedSparqlQuery(
    ids: readonly string[],
    buildQuery: (batch: string[]) => string,
  ): Promise<SparqlResults>;
  fetchCommonsImageInfo(
    fileTitles: readonly string[],
  ): Promise<CommonsImageInfoResponse>;
  fetchArticlePageviews(
    project: string,
    articleTitle: string,
    startYYYYMM01: string,
    endYYYYMM01: string,
  ): Promise<number>;
  fetchWikipediaSummary(
    title: string,
    lang?: WikipediaLanguage,
  ): Promise<WikipediaSummaryResponse | undefined>;
  sleep(ms: number): Promise<void>;
}

export interface FetchStageOptions {
  rawDir?: string;
  client?: WikimediaClient;
}

const ENTITY_URI_PATTERN = /\/entity\/(Q\d+)$/;

export function extractWikidataQid(uri: string): string | undefined {
  return ENTITY_URI_PATTERN.exec(uri)?.[1];
}

// Pageviews and Wikipedia REST expect a bare title, while Wikidata supplies a
// full article URL.
export function extractWikipediaArticleTitle(
  articleUrl: string,
): string | undefined {
  let pathname: string;
  try {
    pathname = new URL(articleUrl).pathname;
  } catch {
    return undefined;
  }
  const title = decodeURIComponent(pathname.split('/').pop() ?? '');
  return title || undefined;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isCommonsImageInfoResponse(
  value: unknown,
): value is CommonsImageInfoResponse {
  if (typeof value !== 'object' || value === null) return false;
  const query = (value as Record<string, unknown>).query;
  if (query === undefined) return true;
  if (typeof query !== 'object' || query === null) return false;
  const pages = (query as Record<string, unknown>).pages;
  return pages === undefined || Array.isArray(pages);
}

function isPageviewsPerArticleResponse(
  value: unknown,
): value is PageviewsPerArticleResponse {
  if (typeof value !== 'object' || value === null) return false;
  const items = (value as Record<string, unknown>).items;
  if (items === undefined) return true;
  return (
    Array.isArray(items) &&
    items.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Record<string, unknown>).views === 'number',
    )
  );
}

function isWikipediaSummaryResponse(
  value: unknown,
): value is WikipediaSummaryResponse {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    (candidate.type === undefined || typeof candidate.type === 'string') &&
    (candidate.extract === undefined || typeof candidate.extract === 'string')
  );
}

interface RequestOptions {
  apiName: string;
  timeoutMs: number;
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: RequestInit['body'];
  allow404?: boolean;
}

export function createWikimediaClient(
  options: WikimediaClientOptions = {},
): WikimediaClient {
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleepImpl = options.sleep ?? defaultSleep;

  async function requestJson(
    url: string,
    request: RequestOptions,
  ): Promise<unknown> {
    for (let attempt = 1; ; attempt++) {
      const response = await fetchImpl(url, {
        method: request.method,
        headers: {
          'User-Agent': USER_AGENT,
          ...request.headers,
        },
        body: request.body,
        signal: AbortSignal.timeout(request.timeoutMs),
      });

      if (request.allow404 && response.status === 404) return undefined;

      if (attempt <= MAX_RETRIES) {
        if (response.status === 429) {
          const retryAfterHeader = Number(response.headers.get('retry-after'));
          const retryAfterSeconds =
            Number.isFinite(retryAfterHeader) && retryAfterHeader > 0
              ? retryAfterHeader
              : 5 * attempt;
          await sleepImpl(retryAfterSeconds * 1000);
          continue;
        }

        if (RETRYABLE_SERVER_ERROR_STATUSES.has(response.status)) {
          await sleepImpl(BACKOFF_BASE_MS * 2 ** (attempt - 1));
          continue;
        }
      }

      if (!response.ok) {
        const body = await response.text();
        throw new Error(
          `${request.apiName} returned HTTP ${response.status}: ${body.slice(0, 500)}`,
        );
      }

      return response.json();
    }
  }

  async function runSparqlQuery(query: string): Promise<SparqlResults> {
    const json = await requestJson(SPARQL_ENDPOINT, {
      apiName: 'Wikidata Query Service',
      timeoutMs: SPARQL_TIMEOUT_MS,
      method: 'POST',
      headers: {
        Accept: 'application/sparql-results+json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ query }),
    });
    return validateSparqlResultShape(json);
  }

  // Runs a VALUES-clause query in batches over a list of Wikidata QIDs,
  // tolerating individual batch failures (best-effort — a failed batch skips
  // those ~50 entities rather than aborting the whole pass).
  async function runBatchedSparqlQuery(
    ids: readonly string[],
    buildQuery: (batch: string[]) => string,
  ): Promise<SparqlResults> {
    let vars: string[] = [];
    const bindings: SparqlResults['results']['bindings'] = [];

    for (let i = 0; i < ids.length; i += SPARQL_BATCH_SIZE) {
      const batch = ids.slice(i, i + SPARQL_BATCH_SIZE);
      const batchNumber = Math.floor(i / SPARQL_BATCH_SIZE) + 1;
      try {
        const result = await runSparqlQuery(buildQuery(batch));
        vars = result.head.vars;
        bindings.push(...result.results.bindings);
        console.log(
          `    batch ${batchNumber}: +${result.results.bindings.length} rows (total ${bindings.length})`,
        );
      } catch (error) {
        console.warn(
          `    batch ${batchNumber}: failed (${(error as Error).message}); skipping.`,
        );
      }
      if (i + SPARQL_BATCH_SIZE < ids.length)
        await sleepImpl(SPARQL_BATCH_DELAY_MS);
    }

    return { head: { vars }, results: { bindings } };
  }

  // Fetches `imageinfo`/`extmetadata` for up to 50 `File:`-prefixed titles in
  // one request (MediaWiki's per-request limit for unauthenticated callers).
  async function fetchCommonsImageInfo(
    fileTitles: readonly string[],
  ): Promise<CommonsImageInfoResponse> {
    const params = new URLSearchParams({
      action: 'query',
      prop: 'imageinfo',
      iiprop: 'extmetadata',
      titles: fileTitles.join('|'),
      format: 'json',
      formatversion: '2',
    });
    const json = await requestJson(`${COMMONS_ENDPOINT}?${params.toString()}`, {
      apiName: 'Commons imageinfo API',
      timeoutMs: REST_TIMEOUT_MS,
    });
    if (!isCommonsImageInfoResponse(json)) {
      throw new Error(
        'Commons imageinfo API response is not the expected query.pages shape.',
      );
    }
    return json;
  }

  // Sums monthly pageviews for one article title on one Wikipedia project over
  // `[startYYYYMM01, endYYYYMM01]`. A 404 means no data for that title/period
  // and resolves to 0 without retrying.
  async function fetchArticlePageviews(
    project: string,
    articleTitle: string,
    startYYYYMM01: string,
    endYYYYMM01: string,
  ): Promise<number> {
    const encodedTitle = encodeURIComponent(articleTitle);
    const url = `${PAGEVIEWS_ENDPOINT}/${project}/all-access/all-agents/${encodedTitle}/monthly/${startYYYYMM01}/${endYYYYMM01}`;
    const json = await requestJson(url, {
      apiName: 'Pageviews API',
      timeoutMs: REST_TIMEOUT_MS,
      allow404: true,
    });
    if (json === undefined) return 0;
    if (!isPageviewsPerArticleResponse(json)) {
      throw new Error(
        'Pageviews API response is not the expected items shape.',
      );
    }
    return (json.items ?? []).reduce((sum, item) => sum + item.views, 0);
  }

  // Fetches the REST summary (including lead-paragraph `extract`) for one
  // Wikipedia article title. A 404 returns `undefined` without retrying.
  async function fetchWikipediaSummary(
    title: string,
    lang: WikipediaLanguage = 'en',
  ): Promise<WikipediaSummaryResponse | undefined> {
    const encodedTitle = encodeURIComponent(title);
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodedTitle}`;
    const json = await requestJson(url, {
      apiName: 'Wikipedia summary API',
      timeoutMs: REST_TIMEOUT_MS,
      headers: { Accept: 'application/json' },
      allow404: true,
    });
    if (json === undefined) return undefined;
    if (!isWikipediaSummaryResponse(json)) {
      throw new Error(
        'Wikipedia summary API response is not the expected shape.',
      );
    }
    return json;
  }

  return {
    runSparqlQuery,
    runBatchedSparqlQuery,
    fetchCommonsImageInfo,
    fetchArticlePageviews,
    fetchWikipediaSummary,
    sleep: sleepImpl,
  };
}
