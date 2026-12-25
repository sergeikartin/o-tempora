import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAGEVIEWS_LANGUAGES } from '../pageviews-languages.ts';
import {
  buildCuratedEnrichmentQuery,
  CONFLICT_DATE_PROPERTIES,
  MILESTONE_DATE_PROPERTIES,
} from './curated-enrichment.ts';

test('batches ids into a single VALUES clause of wd:-prefixed QIDs without corpus-scan filters', () => {
  const query = buildCuratedEnrichmentQuery(
    ['Q198', 'Q362'],
    CONFLICT_DATE_PROPERTIES,
  );
  assert.match(query, /VALUES \?event \{ wd:Q198 wd:Q362 \}/);
  assert.match(query, /\?event wikibase:sitelinks \?sitelinks \./);
  assert.doesNotMatch(query, /FILTER\(\?sitelinks/);
  assert.doesNotMatch(query, /FILTER\(\?date/);
  assert.doesNotMatch(query, /LIMIT/);
  assert.doesNotMatch(query, /OFFSET/);
});

test('selects sitelinks, all 7 pageviews-basket articles, country, image, en/ru names and taglines, and dates with precision/circa', () => {
  const query = buildCuratedEnrichmentQuery(['Q1'], MILESTONE_DATE_PROPERTIES);
  assert.equal(PAGEVIEWS_LANGUAGES.length, 7);
  const articleVars = PAGEVIEWS_LANGUAGES.map(
    (lang) => `\\?article${lang.charAt(0).toUpperCase()}${lang.slice(1)}`,
  ).join(' ');
  assert.match(
    query,
    new RegExp(
      `SELECT \\?event \\?sitelinks ${articleVars} \\?country \\?image \\?nameEn \\?nameRu \\?tagline \\?taglineRu \\?date \\?datePrecision \\?endDate \\?endDatePrecision \\?dateCirca \\?endDateCirca WHERE`,
    ),
  );
  for (const lang of PAGEVIEWS_LANGUAGES) {
    const varName = `article${lang.charAt(0).toUpperCase()}${lang.slice(1)}`;
    assert.match(
      query,
      new RegExp(
        `OPTIONAL \\{ \\?${varName} schema:about \\?event; schema:isPartOf <https://${lang}\\.wikipedia\\.org/>\\. \\}`,
      ),
    );
  }
  assert.match(query, /OPTIONAL \{ \?event wdt:P17 \?country\. \}/);
  assert.match(query, /OPTIONAL \{ \?event wdt:P18 \?image\. \}/);
  assert.match(
    query,
    /OPTIONAL \{ \?event rdfs:label \?nameEn \. FILTER\(LANG\(\?nameEn\) = "en"\) \}/,
  );
  assert.match(
    query,
    /OPTIONAL \{ \?event rdfs:label \?nameRu \. FILTER\(LANG\(\?nameRu\) = "ru"\) \}/,
  );
  assert.match(
    query,
    /OPTIONAL \{ \?event schema:description \?tagline \. FILTER\(LANG\(\?tagline\) = "en"\) \}/,
  );
  assert.match(
    query,
    /OPTIONAL \{ \?event schema:description \?taglineRu \. FILTER\(LANG\(\?taglineRu\) = "ru"\) \}/,
  );
});

test('keeps P580 before P585 in Conflicts COALESCE and uses BestRank statement value nodes', () => {
  const query = buildCuratedEnrichmentQuery(['Q198'], CONFLICT_DATE_PROPERTIES);
  for (const property of ['P580', 'P585']) {
    const v = property.toLowerCase();
    assert.match(query, new RegExp(`\\?event p:${property} \\?${v}Statement`));
    assert.match(query, new RegExp(`\\?${v}Statement a wikibase:BestRank \\.`));
    assert.match(
      query,
      new RegExp(`\\?${v}Statement psv:${property} \\?${v}Value`),
    );
    assert.match(
      query,
      new RegExp(
        `\\?${v}Value wikibase:timeValue \\?${v}Time ;\\s*wikibase:timePrecision \\?${v}Precision`,
      ),
    );
  }
  assert.match(query, /BIND\(COALESCE\(\?p580Time, \?p585Time\) AS \?date\)/);
  assert.match(
    query,
    /BIND\(COALESCE\(\?p580Precision, \?p585Precision\) AS \?datePrecision\)/,
  );
  assert.match(
    query,
    /BIND\(COALESCE\(\?p580Statement, \?p585Statement\) AS \?dateStatement\)/,
  );
});

test('COALESCEs all 10 Milestone date properties in curator-priority order', () => {
  const query = buildCuratedEnrichmentQuery(['Q1'], MILESTONE_DATE_PROPERTIES);
  const timeVars = MILESTONE_DATE_PROPERTIES.map(
    (p) => `\\?${p.toLowerCase()}Time`,
  ).join(', ');
  const precisionVars = MILESTONE_DATE_PROPERTIES.map(
    (p) => `\\?${p.toLowerCase()}Precision`,
  ).join(', ');
  assert.match(
    query,
    new RegExp(`BIND\\(COALESCE\\(${timeVars}\\) AS \\?date\\)`),
  );
  assert.match(
    query,
    new RegExp(`BIND\\(COALESCE\\(${precisionVars}\\) AS \\?datePrecision\\)`),
  );
});

test('binds BestRank P582 endDate with precision and orders by event/date/endDate', () => {
  const query = buildCuratedEnrichmentQuery(['Q1'], CONFLICT_DATE_PROPERTIES);
  assert.match(query, /\?event p:P582 \?endDateStatement/);
  assert.match(query, /\?endDateStatement a wikibase:BestRank \./);
  assert.match(query, /\?endDateStatement psv:P582 \?endDateValue/);
  assert.match(
    query,
    /\?endDateValue wikibase:timeValue \?endDate ;\s*wikibase:timePrecision \?endDatePrecision/,
  );
  assert.match(query, /ORDER BY \?event \?date \?endDate\s*$/);
});
