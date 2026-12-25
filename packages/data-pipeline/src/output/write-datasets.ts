import {
  DETAIL_BUCKET_COUNT,
  type DetailBucket,
  detailBucketForSlug,
  type EntityDetails,
} from '@o-tempora/shared-types';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

export function stripDetailFields<T extends EntityDetails>(
  entry: T,
): DistributiveOmit<T, keyof EntityDetails> {
  const {
    description: _description,
    wikipediaUrl: _wikipediaUrl,
    image: _image,
    imageAttribution: _imageAttribution,
    ...mark
  } = entry;
  return mark as DistributiveOmit<T, keyof EntityDetails>;
}

export function extractEntityDetails(entry: EntityDetails): EntityDetails {
  return {
    ...(entry.description ? { description: entry.description } : {}),
    wikipediaUrl: entry.wikipediaUrl,
    ...(entry.image ? { image: entry.image } : {}),
    ...(entry.imageAttribution
      ? { imageAttribution: entry.imageAttribution }
      : {}),
  };
}

export function buildDetailBuckets(
  entries: readonly (EntityDetails & { slug: string; hasProfile?: true })[],
): Map<string, DetailBucket> {
  const buckets = new Map<string, DetailBucket>();
  for (let i = 0; i < DETAIL_BUCKET_COUNT; i++) {
    buckets.set(i.toString(16), {});
  }
  for (const entry of entries) {
    if (entry.hasProfile) continue;
    const bucketId = detailBucketForSlug(entry.slug);
    const bucket = buckets.get(bucketId);
    if (bucket) {
      bucket[entry.slug] = extractEntityDetails(entry);
    }
  }
  return buckets;
}

export interface MarkTierSplit<T> {
  core: T[];
  extended: T[];
}

// Splits a built lane array into the 2 Mark tiers: `core` (Levels 1+2,
// fameScore >= coreFloor or shipped Profile) and `extended` (Levels 3+4,
// everything below). Preserves `entries`' order within each tier.
export function splitCoreAndExtended<
  T extends { fameScore: number; hasProfile?: true },
>(entries: T[], coreFloor: number): MarkTierSplit<T> {
  const core: T[] = [];
  const extended: T[] = [];
  for (const entry of entries) {
    if (entry.fameScore >= coreFloor || entry.hasProfile === true)
      core.push(entry);
    else extended.push(entry);
  }
  return { core, extended };
}
