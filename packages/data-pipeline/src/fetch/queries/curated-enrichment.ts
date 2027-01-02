import { articleVar, PAGEVIEWS_LANGUAGES } from '../pageviews-languages.ts';

// Conflict-group events prefer P580 (start time) over P585 (point in time):
// some items (e.g. Q127751 Wars of the Roses) carry a looser P585 or P571
// claim that would clobber the real start.
export const CONFLICT_DATE_PROPERTIES = ['P580', 'P585'] as const;

// Non-conflict events span many entity shapes (inventions, discoveries,
// publications, institutions, launches, structures...), so no single property
// reliably holds the date. Priority order: P575 (discovery/invention),
// P571 (inception), P577 (publication), P580 (start time), P585 (point in time),
// then narrow fallbacks (P569 birth, P606 first flight, P619 spacecraft launch,
// P729 service entry, P1619 official opening).
export const EVENT_DATE_PROPERTIES = [
  'P575',
  'P571',
  'P577',
  'P580',
  'P585',
  'P569',
  'P606',
  'P619',
  'P729',
  'P1619',
] as const;

function dateVar(property: string): string {
  return property.toLowerCase();
}

function articleOptionalBlocks(): string {
  return PAGEVIEWS_LANGUAGES.map(
    (lang) =>
      `  OPTIONAL { ?${articleVar(lang)} schema:about ?event; schema:isPartOf <https://${lang}.wikipedia.org/>. }`,
  ).join('\n');
}

// Each date property uses the p:/psv: statement-value-node pattern (exposing
// wikibase:timePrecision alongside the date) and is restricted to
// wikibase:BestRank so a Preferred-rank claim wins over a Normal-rank one.
function dateOptionalBlocks(dateProperties: readonly string[]): string {
  return dateProperties
    .map((property) => {
      const v = dateVar(property);
      return `  OPTIONAL {
    ?event p:${property} ?${v}Statement .
    ?${v}Statement a wikibase:BestRank .
    ?${v}Statement psv:${property} ?${v}Value .
    ?${v}Value wikibase:timeValue ?${v}Time ;
               wikibase:timePrecision ?${v}Precision .
  }`;
    })
    .join('\n');
}

// Parameterized VALUES-clause SPARQL enrichment query for curated Events.
// Backfills sitelinks (-> fameScore), per-language article URLs across the
// 7-language pageviews basket, country QIDs (-> regionTags), P18 image URI,
// English and Russian names/taglines, priority-ordered start date with
// precision and circa qualifier, and optional P582 end date. ORDER BY
// ?event ?date ?endDate makes the earliest claim win ties among equally ranked
// statements.
export function buildCuratedEnrichmentQuery(
  ids: readonly string[],
  dateProperties: readonly string[],
): string {
  const values = ids.map((id) => `wd:${id}`).join(' ');
  const articleVars = PAGEVIEWS_LANGUAGES.map(
    (lang) => `?${articleVar(lang)}`,
  ).join(' ');
  const timeVars = dateProperties
    .map((property) => `?${dateVar(property)}Time`)
    .join(', ');
  const precisionVars = dateProperties
    .map((property) => `?${dateVar(property)}Precision`)
    .join(', ');
  const statementVars = dateProperties
    .map((property) => `?${dateVar(property)}Statement`)
    .join(', ');

  return `
SELECT ?event ?sitelinks ${articleVars} ?country ?image ?nameEn ?nameRu ?tagline ?taglineRu ?date ?datePrecision ?endDate ?endDatePrecision ?dateCirca ?endDateCirca WHERE {
  VALUES ?event { ${values} }
  ?event wikibase:sitelinks ?sitelinks .
${articleOptionalBlocks()}
  OPTIONAL { ?event wdt:P17 ?country. }
  OPTIONAL { ?event wdt:P18 ?image. }
  OPTIONAL { ?event rdfs:label ?nameEn . FILTER(LANG(?nameEn) = "en") }
  OPTIONAL { ?event rdfs:label ?nameRu . FILTER(LANG(?nameRu) = "ru") }
  OPTIONAL { ?event schema:description ?tagline . FILTER(LANG(?tagline) = "en") }
  OPTIONAL { ?event schema:description ?taglineRu . FILTER(LANG(?taglineRu) = "ru") }
${dateOptionalBlocks(dateProperties)}
  BIND(COALESCE(${timeVars}) AS ?date)
  BIND(COALESCE(${precisionVars}) AS ?datePrecision)
  BIND(COALESCE(${statementVars}) AS ?dateStatement)
  BIND(IF(BOUND(?dateStatement), EXISTS { ?dateStatement pq:P1480 wd:Q5727902 }, false) AS ?dateCirca)
  OPTIONAL {
    ?event p:P582 ?endDateStatement .
    ?endDateStatement a wikibase:BestRank .
    ?endDateStatement psv:P582 ?endDateValue .
    ?endDateValue wikibase:timeValue ?endDate ;
                   wikibase:timePrecision ?endDatePrecision .
    BIND(EXISTS { ?endDateStatement pq:P1480 wd:Q5727902 } AS ?endDateCirca)
  }
}
ORDER BY ?event ?date ?endDate
`.trim();
}
