import {
  fetchConflictsEnrichment,
  fetchMilestonesEnrichment,
} from './fetch-curated-enrichment.ts';
import { fetchImageAttribution } from './fetch-image-attribution.ts';
import { fetchPageviews } from './fetch-pageviews.ts';
import { fetchPantheon } from './fetch-pantheon.ts';
import { fetchTaglines } from './fetch-taglines.ts';
import { fetchWikipediaExtracts } from './fetch-wikipedia-extracts.ts';
import { type Lane, parseLaneFlag } from './lane.ts';
import { parseQidsFlag, type QidFilter } from './qid-filter.ts';
import { createWikimediaClient } from './wikimedia-client.ts';

const client = createWikimediaClient();

// Tagline enrichment reads the Pantheon snapshot from disk.
async function fetchPeopleLane(qids: QidFilter): Promise<void> {
  // A QID-scoped run reuses the Pantheon CSV already on disk.
  if (!qids) await fetchPantheon();
  await fetchTaglines(qids, { client });
  await fetchImageAttribution('people', qids, { client });
  await fetchWikipediaExtracts('people', qids, { client });
}

async function fetchConflictsLane(qids: QidFilter): Promise<void> {
  await fetchConflictsEnrichment(qids, { client });
  await fetchImageAttribution('conflicts', qids, { client });
  await fetchPageviews('conflicts', qids, { client });
  await fetchWikipediaExtracts('conflicts', qids, { client });
}

async function fetchMilestonesLane(qids: QidFilter): Promise<void> {
  await fetchMilestonesEnrichment(qids, { client });
  await fetchImageAttribution('milestones', qids, { client });
  await fetchPageviews('milestones', qids, { client });
  await fetchWikipediaExtracts('milestones', qids, { client });
}

const LANE_RUNNERS: Record<Lane, (qids: QidFilter) => Promise<void>> = {
  people: fetchPeopleLane,
  conflicts: fetchConflictsLane,
  milestones: fetchMilestonesLane,
};

// Run each stage once across all lanes so each stage can manage request concurrency and pacing.
async function fetchAllLanes(qids: QidFilter): Promise<void> {
  if (!qids) await fetchPantheon();
  // Depends on people-pantheon.raw.csv (reads the HPI-filtered wd_id candidates);
  // must run after fetchPantheon().
  await fetchTaglines(qids, { client });
  await fetchMilestonesEnrichment(qids, { client });
  await fetchConflictsEnrichment(qids, { client });
  // Image attribution needs the P18 image URLs written by enrichment.
  await fetchImageAttribution(undefined, qids, { client });
  // Pageviews needs the article URLs written by Conflicts and Milestones enrichment.
  await fetchPageviews(undefined, qids, { client });
  // Extracts need Pantheon’s English slugs and the article URLs written by enrichment.
  await fetchWikipediaExtracts(undefined, qids, { client });
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const lane = parseLaneFlag(argv);
  const qids = parseQidsFlag(argv);
  await (lane ? LANE_RUNNERS[lane] : fetchAllLanes)(qids);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
