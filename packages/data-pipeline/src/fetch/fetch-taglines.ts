import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePantheonCsv } from './pantheon-row-shape.ts';
import { DEFAULT_RAW_DIR, type QidFilter } from './qid-filter.ts';
import { MIN_HPI } from './queries/min-hpi.ts';
import { buildTaglinesQuery } from './queries/taglines.ts';
import { validateSparqlResultShape } from './validate-sparql-result.ts';
import {
  createWikimediaClient,
  extractWikidataQid,
  type FetchStageOptions,
} from './wikimedia-client.ts';

// Skip Wikidata requests for Pantheon rows that cannot clear the published HPI
// floor.
export async function fetchTaglines(
  qids?: QidFilter,
  options: FetchStageOptions = {},
): Promise<void> {
  const rawDir = options.rawDir ?? DEFAULT_RAW_DIR;
  const client = options.client ?? createWikimediaClient();

  const csvPath = path.join(rawDir, 'people-pantheon.raw.csv');
  const rows = parsePantheonCsv(await readFile(csvPath, 'utf8'));
  const personIds = [
    ...new Set(
      rows
        .filter((row) => row.hpi >= MIN_HPI && (!qids || qids.has(row.wdId)))
        .map((row) => row.wdId),
    ),
  ];

  console.log(
    `Fetching taglines for ${personIds.length} people at or above HPI ${MIN_HPI}...`,
  );

  if (qids && personIds.length === 0) return;

  const fetched = await client.runBatchedSparqlQuery(
    personIds,
    buildTaglinesQuery,
  );

  const outputPath = path.join(rawDir, 'people-taglines.raw.json');
  // Scoped runs replace only the selected people's bindings in the existing
  // file.
  const output = qids
    ? {
        ...fetched,
        results: {
          bindings: [
            ...validateSparqlResultShape(
              JSON.parse(await readFile(outputPath, 'utf8')),
            ).results.bindings.filter((row) => {
              const id = row.person?.value
                ? extractWikidataQid(row.person.value)
                : undefined;
              return !id || !qids.has(id);
            }),
            ...fetched.results.bindings,
          ],
        },
      }
    : fetched;
  await writeFile(outputPath, JSON.stringify(output, null, 2));
  console.log(`Wrote ${output.results.bindings.length} rows to ${outputPath}`);
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  fetchTaglines().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
