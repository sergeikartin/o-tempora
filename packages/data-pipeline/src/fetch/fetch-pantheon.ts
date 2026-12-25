import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Bunzip from 'seek-bzip';
import { DEFAULT_RAW_DIR } from './qid-filter.ts';

// Pin the 2025 snapshot so a new release cannot silently change the input schema.
const DATASET_URL =
  'https://storage.googleapis.com/pantheon-public-data/person_2025_update.csv.bz2';

export interface FetchPantheonOptions {
  rawDir?: string;
  fetchImpl?: typeof fetch;
}

export async function fetchPantheon(
  options: FetchPantheonOptions = {},
): Promise<void> {
  const rawDir = options.rawDir ?? DEFAULT_RAW_DIR;
  const fetchImpl = options.fetchImpl ?? fetch;
  const outputPath = path.join(rawDir, 'people-pantheon.raw.csv');

  console.log(
    `Downloading Pantheon 2025 Person Dataset from ${DATASET_URL}...`,
  );
  const response = await fetchImpl(DATASET_URL);
  if (!response.ok) {
    throw new Error(
      `Pantheon dataset download returned HTTP ${response.status}`,
    );
  }
  const compressed = Buffer.from(await response.arrayBuffer());
  console.log(`Downloaded ${compressed.length} bytes, decompressing...`);

  // Decompressed, not raw .bz2: Fetch's "raw results only" rule is about not
  // transforming the data, and a plain CSV is readable and diffable in git.
  const decompressed = Bunzip.decode(compressed);

  await mkdir(rawDir, { recursive: true });
  await writeFile(outputPath, decompressed);
  console.log(`Wrote ${decompressed.length} bytes to ${outputPath}`);
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  fetchPantheon().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
