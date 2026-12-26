import { useMemo } from 'react';
import type { EntityType } from '../../../shared/lib/entity';
import type { MarkDataset } from '../../../shared/types';

const MAX_RESULTS = 8;
const EMPTY_INDEX: MarkDataset = { people: [], conflicts: [], milestones: [] };

export interface SearchResult {
  id: string;
  slug: string;
  entityType: EntityType;
  name: string;
  fameScore: number;
  hasProfile?: true;
}

interface UseTimelineSearchArgs {
  query: string;
  index: MarkDataset | null;
}

interface RankedSearchResult extends SearchResult {
  matchTier: number;
}

function matchTierFor(
  entity: { name: string; tagline: string },
  query: string,
): number {
  const nameLower = entity.name.toLowerCase();
  if (nameLower === query) return 2;
  if (nameLower.includes(query)) return 1;
  if (entity.tagline.toLowerCase().includes(query)) return 0;
  return -1;
}

function matchLane(
  entries: readonly {
    id: string;
    slug: string;
    name: string;
    tagline: string;
    fameScore: number;
    hasProfile?: true;
  }[],
  query: string,
  entityType: EntityType,
): RankedSearchResult[] {
  const results: RankedSearchResult[] = [];
  for (const entry of entries) {
    const matchTier = matchTierFor(entry, query);
    if (matchTier < 0) continue;
    results.push({
      id: entry.id,
      slug: entry.slug,
      name: entry.name,
      fameScore: entry.fameScore,
      entityType,
      ...(entry.hasProfile ? { hasProfile: true as const } : {}),
      matchTier,
    });
  }
  return results;
}

// Global Search across all shipped entities (core + extended) and all three
// lanes, independent of active Timeline filters. Curated Profiles rank ahead of
// unprofiled entries of comparable match quality.
export function useTimelineSearch({ query, index }: UseTimelineSearchArgs) {
  const { people, conflicts, milestones } = index ?? EMPTY_INDEX;

  return useMemo<SearchResult[]>(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return [];

    const matched: RankedSearchResult[] = [
      ...matchLane(people, trimmed, 'person'),
      ...matchLane(conflicts, trimmed, 'conflict'),
      ...matchLane(milestones, trimmed, 'milestone'),
    ];

    return matched
      .sort(
        (a, b) =>
          b.matchTier - a.matchTier ||
          Number(Boolean(b.hasProfile)) - Number(Boolean(a.hasProfile)) ||
          b.fameScore - a.fameScore,
      )
      .slice(0, MAX_RESULTS)
      .map(({ matchTier: _tier, ...result }) => result);
  }, [query, people, conflicts, milestones]);
}
