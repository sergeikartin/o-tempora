import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createWikimediaClient,
  extractWikidataQid,
  extractWikipediaArticleTitle,
} from './wikimedia-client.ts';

const EMPTY_SPARQL = { head: { vars: [] }, results: { bindings: [] } };

function jsonResponse(
  body: unknown,
  status: number,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), { status, headers });
}

test('retries HTTP 502/503/504 with exponential backoff, then succeeds', async () => {
  const statuses = [502, 503, 504, 200];
  const delays: number[] = [];
  let calls = 0;
  const client = createWikimediaClient({
    fetchImpl: (async () => {
      const status = statuses[calls] ?? 200;
      calls++;
      return status === 200
        ? jsonResponse(EMPTY_SPARQL, 200)
        : jsonResponse({}, status);
    }) as typeof fetch,
    sleep: async (ms) => {
      delays.push(ms);
    },
  });

  const result = await client.runSparqlQuery('SELECT * WHERE {}');

  assert.equal(calls, 4);
  assert.deepEqual(delays, [2_000, 4_000, 8_000]);
  assert.deepEqual(result, EMPTY_SPARQL);
});

test('gives up on 502 after exhausting retries', async () => {
  let calls = 0;
  const delays: number[] = [];
  const client = createWikimediaClient({
    fetchImpl: (async () => {
      calls++;
      return jsonResponse('server error', 502);
    }) as typeof fetch,
    sleep: async (ms) => {
      delays.push(ms);
    },
  });

  await assert.rejects(
    client.runSparqlQuery('SELECT * WHERE {}'),
    /Wikidata Query Service returned HTTP 502/,
  );
  assert.equal(calls, 4);
  assert.deepEqual(delays, [2_000, 4_000, 8_000]);
});

test('retries HTTP 429 using Retry-After when present, or linear fallback seconds when absent', async () => {
  const delays: number[] = [];
  let calls = 0;
  const client = createWikimediaClient({
    fetchImpl: (async () => {
      calls++;
      if (calls === 1) return jsonResponse({}, 429, { 'retry-after': '3' });
      if (calls === 2) return jsonResponse({}, 429);
      return jsonResponse({ type: 'standard', extract: 'Paced.' }, 200);
    }) as typeof fetch,
    sleep: async (ms) => {
      delays.push(ms);
    },
  });

  const result = await client.fetchWikipediaSummary('Paced_Title');

  assert.equal(calls, 3);
  assert.deepEqual(delays, [3_000, 10_000]);
  assert.deepEqual(result, { type: 'standard', extract: 'Paced.' });
});

test('does not retry a non-retryable status like 400', async () => {
  let calls = 0;
  const client = createWikimediaClient({
    fetchImpl: (async () => {
      calls++;
      return jsonResponse('bad request', 400);
    }) as typeof fetch,
    sleep: async () => {
      assert.fail('should not sleep on 400');
    },
  });

  await assert.rejects(client.runSparqlQuery('SELECT * WHERE {}'), /HTTP 400/);
  assert.equal(calls, 1);
});

test('runSparqlQuery sends form-encoded POST with User-Agent and Accept headers', async () => {
  let capturedUrl = '';
  let capturedInit: RequestInit | undefined;
  const client = createWikimediaClient({
    fetchImpl: (async (url: string | URL, init?: RequestInit) => {
      capturedUrl = url.toString();
      capturedInit = init;
      return jsonResponse(EMPTY_SPARQL, 200);
    }) as typeof fetch,
    sleep: async () => {},
  });

  await client.runSparqlQuery('SELECT ?x WHERE {}');

  assert.equal(capturedUrl, 'https://query.wikidata.org/sparql');
  assert.equal(capturedInit?.method, 'POST');
  const headers = capturedInit?.headers as Record<string, string>;
  assert.match(headers['User-Agent'] ?? '', /o-tempora-data-pipeline/);
  assert.equal(headers.Accept, 'application/sparql-results+json');
  assert.equal(headers['Content-Type'], 'application/x-www-form-urlencoded');
});

test('runBatchedSparqlQuery batches ids in groups of 50, paces between batches, and skips failed batches', async (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  const batches: string[][] = [];
  const delays: number[] = [];
  let batchCall = 0;
  const client = createWikimediaClient({
    fetchImpl: (async () => {
      batchCall++;
      if (batchCall === 2) return jsonResponse('bad request', 400);
      return jsonResponse(
        {
          head: { vars: ['x'] },
          results: {
            bindings: [{ x: { type: 'literal', value: `b${batchCall}` } }],
          },
        },
        200,
      );
    }) as typeof fetch,
    sleep: async (ms) => {
      delays.push(ms);
    },
  });

  const ids = Array.from({ length: 105 }, (_, i) => `Q${i + 1}`);
  const result = await client.runBatchedSparqlQuery(ids, (batch) => {
    batches.push(batch);
    return `VALUES ?x { ${batch.join(' ')} }`;
  });

  assert.deepEqual(
    batches.map((b) => b.length),
    [50, 50, 5],
  );
  assert.deepEqual(delays, [500, 500]);
  assert.deepEqual(result.head.vars, ['x']);
  assert.deepEqual(
    result.results.bindings.map((b) => b.x?.value),
    ['b1', 'b3'],
  );
});

test('fetchCommonsImageInfo sends titles= and iiprop=extmetadata and validates response shape', async () => {
  let requestedUrl = '';
  const client = createWikimediaClient({
    fetchImpl: (async (url: string | URL) => {
      requestedUrl = url.toString();
      return jsonResponse(
        {
          query: {
            pages: [{ title: 'File:A.jpg', imageinfo: [{ extmetadata: {} }] }],
          },
        },
        200,
      );
    }) as typeof fetch,
    sleep: async () => {},
  });

  const result = await client.fetchCommonsImageInfo([
    'File:A.jpg',
    'File:B.jpg',
  ]);

  assert.match(requestedUrl, /titles=File%3AA\.jpg%7CFile%3AB\.jpg/);
  assert.match(requestedUrl, /iiprop=extmetadata/);
  assert.equal(result.query?.pages?.[0]?.title, 'File:A.jpg');

  const malformedClient = createWikimediaClient({
    fetchImpl: (async () =>
      jsonResponse(
        { query: { pages: { notAnArray: true } } },
        200,
      )) as typeof fetch,
  });
  await assert.rejects(
    malformedClient.fetchCommonsImageInfo(['File:A.jpg']),
    /expected query\.pages shape/,
  );
});

test('fetchArticlePageviews builds per-article monthly URL, sums views, handles 404 as 0, and validates shape', async () => {
  let requestedUrl = '';
  const client = createWikimediaClient({
    fetchImpl: (async (url: string | URL) => {
      requestedUrl = url.toString();
      return jsonResponse(
        { items: [{ views: 100 }, { views: 250 }, { views: 40 }] },
        200,
      );
    }) as typeof fetch,
  });

  const total = await client.fetchArticlePageviews(
    'en.wikipedia',
    'World_War_II',
    '20220101',
    '20251201',
  );
  assert.equal(
    requestedUrl,
    'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/all-agents/World_War_II/monthly/20220101/20251201',
  );
  assert.equal(total, 390);

  let notFoundCalls = 0;
  const notFoundClient = createWikimediaClient({
    fetchImpl: (async () => {
      notFoundCalls++;
      return jsonResponse({ type: 'not_found' }, 404);
    }) as typeof fetch,
  });
  assert.equal(
    await notFoundClient.fetchArticlePageviews(
      'en.wikipedia',
      'Missing',
      '20220101',
      '20251201',
    ),
    0,
  );
  assert.equal(notFoundCalls, 1);

  const malformedClient = createWikimediaClient({
    fetchImpl: (async () =>
      jsonResponse({ items: { notAnArray: true } }, 200)) as typeof fetch,
  });
  await assert.rejects(
    malformedClient.fetchArticlePageviews(
      'en.wikipedia',
      'X',
      '20220101',
      '20251201',
    ),
    /expected items shape/,
  );
});

test('fetchWikipediaSummary encodes titles for en and ru hosts, treats 404 as undefined, and validates shape', async () => {
  const requestedUrls: string[] = [];
  const client = createWikimediaClient({
    fetchImpl: (async (url: string | URL) => {
      requestedUrls.push(url.toString());
      return jsonResponse(
        { type: 'standard', extract: 'A city in France.' },
        200,
      );
    }) as typeof fetch,
  });

  const en = await client.fetchWikipediaSummary('Saint-Étienne, Loire');
  await client.fetchWikipediaSummary('Сент-Этьен', 'ru');

  assert.deepEqual(en, { type: 'standard', extract: 'A city in France.' });
  assert.deepEqual(requestedUrls, [
    'https://en.wikipedia.org/api/rest_v1/page/summary/Saint-%C3%89tienne%2C%20Loire',
    'https://ru.wikipedia.org/api/rest_v1/page/summary/%D0%A1%D0%B5%D0%BD%D1%82-%D0%AD%D1%82%D1%8C%D0%B5%D0%BD',
  ]);

  let notFoundCalls = 0;
  const notFoundClient = createWikimediaClient({
    fetchImpl: (async () => {
      notFoundCalls++;
      return jsonResponse({ type: 'not_found' }, 404);
    }) as typeof fetch,
  });
  assert.equal(
    await notFoundClient.fetchWikipediaSummary('Nonexistent'),
    undefined,
  );
  assert.equal(notFoundCalls, 1);

  const malformedClient = createWikimediaClient({
    fetchImpl: (async () =>
      jsonResponse({ extract: { notAString: true } }, 200)) as typeof fetch,
  });
  await assert.rejects(
    malformedClient.fetchWikipediaSummary('Malformed'),
    /expected shape/,
  );
});

test('extractWikipediaArticleTitle decodes titles and rejects unparseable URLs', () => {
  assert.equal(
    extractWikipediaArticleTitle('https://en.wikipedia.org/wiki/World_War_II'),
    'World_War_II',
  );
  assert.equal(
    extractWikipediaArticleTitle(
      'https://fr.wikipedia.org/wiki/Jacques-Louis%20David',
    ),
    'Jacques-Louis David',
  );
  assert.equal(extractWikipediaArticleTitle('not a url'), undefined);
});

test('extractWikidataQid parses entity URIs and returns undefined otherwise', () => {
  assert.equal(
    extractWikidataQid('http://www.wikidata.org/entity/Q935'),
    'Q935',
  );
  assert.equal(extractWikidataQid('https://example.org/foo'), undefined);
});
