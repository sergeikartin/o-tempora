import { useMemo } from 'react';
import { DETAIL_LEVELS } from '../../../shared/config';
import {
  buildActiveFilters,
  EMPTY_FILTER_SELECTION,
  type EntityType,
  type TimelineFilterSelection,
  visibleConflicts,
  visibleMilestones,
  visiblePeople,
} from '../../../shared/lib/entity';
import type { MarkDataset } from '../../../shared/types';

const MAX_RESULTS = 8;
const DEEPEST_LEVEL = DETAIL_LEVELS[3];
const EMPTY_INDEX: MarkDataset = { people: [], conflicts: [], milestones: [] };

export interface SearchResult {
  id: string;
  slug: string;
  entityType: EntityType;
  name: string;
  fameScore: number;
}

interface UseTimelineSearchArgs {
  query: string;
  index: MarkDataset | null;
  filters?: TimelineFilterSelection;
}

function matchLane(
  entries: readonly {
    id: string;
    slug: string;
    name: string;
    tagline: string;
    fameScore: number;
  }[],
  query: string,
  entityType: EntityType,
): SearchResult[] {
  return entries
    .filter((entry) => matchesQuery(entry, query))
    .map(({ id, slug, name, fameScore }) => ({
      id,
      slug,
      name,
      fameScore,
      entityType,
    }));
}

function matchesQuery(
  entity: { name: string; tagline: string },
  query: string,
): boolean {
  return (
    entity.name.toLowerCase().includes(query) ||
    entity.tagline.toLowerCase().includes(query)
  );
}

// Search uses the canvas filters with the widest supported Fame Score range.
export function useTimelineSearch({
  query,
  index,
  filters: selection = EMPTY_FILTER_SELECTION,
}: UseTimelineSearchArgs) {
  const { people, conflicts, milestones } = index ?? EMPTY_INDEX;

  const activeFilters = useMemo(
    () => buildActiveFilters(DEEPEST_LEVEL.values, selection),
    [selection],
  );
  const filteredPeople = useMemo(
    () => visiblePeople(people, activeFilters),
    [people, activeFilters],
  );
  const filteredConflicts = useMemo(
    () => visibleConflicts(conflicts, activeFilters),
    [conflicts, activeFilters],
  );
  const filteredMilestones = useMemo(
    () => visibleMilestones(milestones, activeFilters),
    [milestones, activeFilters],
  );

  return useMemo<SearchResult[]>(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return [];

    const matched: SearchResult[] = [
      ...matchLane(filteredPeople, trimmed, 'person'),
      ...matchLane(filteredConflicts, trimmed, 'conflict'),
      ...matchLane(filteredMilestones, trimmed, 'milestone'),
    ];

    return matched
      .sort((a, b) => b.fameScore - a.fameScore)
      .slice(0, MAX_RESULTS);
  }, [query, filteredPeople, filteredConflicts, filteredMilestones]);
}
