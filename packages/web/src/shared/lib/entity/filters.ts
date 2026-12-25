import { meetsFameScoreFloor } from '@o-tempora/shared-types';
import type { ConflictsMilestonesFilterValue } from '../../config';
import type { MilestoneCategory, OccupationDomain, Region } from '../../types';
import { MILESTONE_CATEGORY_TO_GROUP } from '../../types';

export function filterByFameScore<T extends { fameScore: number }>(
  items: T[],
  minFameScore: number,
): T[] {
  return items.filter((item) => item.fameScore >= minFameScore);
}

// People-only Occupation Domain filter. Multi-select OR: an item matches if
// its domain is any selected one. An empty selection means unfiltered, not
// "match nothing".
export function filterByOccupationDomain<
  T extends { occupationDomain: OccupationDomain },
>(items: T[], selectedDomains: OccupationDomain[]): T[] {
  if (selectedDomains.length === 0) return items;
  return items.filter((item) =>
    selectedDomains.includes(item.occupationDomain),
  );
}

// Region filter shared by all three lanes, applied to the raw per-lane
// datasets rather than the mapped *Item render shapes. `regionsOf` keeps it
// agnostic to the lanes' entity types. Multi-select OR, empty selection
// means unfiltered; an item with no region tags is excluded whenever any
// region is selected (GLOSSARY.md's Region).
export function filterByRegion<T>(
  items: T[],
  selectedRegions: Region[],
  regionsOf: (item: T) => Region[],
): T[] {
  if (selectedRegions.length === 0) return items;
  return items.filter((item) =>
    regionsOf(item).some((region) => selectedRegions.includes(region)),
  );
}

// Milestones-only: filters at the group level (MILESTONE_CATEGORY_TO_GROUP),
// not the leaf categories. 'conflicts' never equals a group, so it has no
// effect here.
export function filterByMilestoneCategoryGroup<
  T extends { category: MilestoneCategory },
>(items: T[], selectedValues: ConflictsMilestonesFilterValue[]): T[] {
  if (selectedValues.length === 0) return items;
  return items.filter((item) =>
    selectedValues.includes(MILESTONE_CATEGORY_TO_GROUP[item.category]),
  );
}

// Conflicts-only: Conflicts have no grouping of their own
// (docs/adr/0002-milestone-category-group-conflicts-blanket-toggle.md), so
// this is an all-or-nothing gate on the 'conflicts' value, not a per-item
// predicate.
export function filterConflictsByFilterValues<T>(
  items: T[],
  selectedValues: ConflictsMilestonesFilterValue[],
): T[] {
  if (selectedValues.length === 0) return items;
  return selectedValues.includes('conflicts') ? items : [];
}

// Multi-select filter choices shared between the Filters Panel, Search, and
// ActiveFilters assembly. Empty arrays mean unfiltered.
export interface TimelineFilterSelection {
  selectedDomains: OccupationDomain[];
  selectedRegions: Region[];
  selectedConflictsMilestonesValues: ConflictsMilestonesFilterValue[];
}

export const EMPTY_FILTER_SELECTION: TimelineFilterSelection = {
  selectedDomains: [],
  selectedRegions: [],
  selectedConflictsMilestonesValues: [],
};

// Every filter that narrows what the lanes draw, as one value. The lane
// pipelines below serve the canvas and Selection at the current Detail Level.
// Search uses them with Deep Cut's floors and the other filters as selected.
export interface ActiveFilters extends TimelineFilterSelection {
  fameScoreValues: { people: number; conflicts: number; milestones: number };
  // Active Selection and its Profile Connections; bypasses the Detail Level
  // Fame Score floor while still obeying explicit filters.
  surfacedSlugs?: ReadonlySet<string>;
}

export function buildActiveFilters(
  fameScoreValues: ActiveFilters['fameScoreValues'],
  selection: TimelineFilterSelection = EMPTY_FILTER_SELECTION,
  surfacedSlugs?: ReadonlySet<string>,
): ActiveFilters {
  return {
    fameScoreValues,
    selectedDomains: selection.selectedDomains,
    selectedRegions: selection.selectedRegions,
    selectedConflictsMilestonesValues:
      selection.selectedConflictsMilestonesValues,
    surfacedSlugs,
  };
}

export function visiblePeople<
  T extends {
    fameScore: number;
    slug: string;
    occupationDomain: OccupationDomain;
    regionTags: Region[];
  },
>(people: T[], filters: ActiveFilters): T[] {
  return filterByRegion(
    filterByOccupationDomain(
      people.filter(
        (person) =>
          filters.surfacedSlugs?.has(person.slug) ||
          meetsFameScoreFloor(person, 'people', filters.fameScoreValues.people),
      ),
      filters.selectedDomains,
    ),
    filters.selectedRegions,
    (person) => person.regionTags,
  );
}

export function visibleConflicts<
  T extends { fameScore: number; slug: string; regionTags: Region[] },
>(conflicts: T[], filters: ActiveFilters): T[] {
  return filterConflictsByFilterValues(
    filterByRegion(
      conflicts.filter(
        (entry) =>
          filters.surfacedSlugs?.has(entry.slug) ||
          entry.fameScore >= filters.fameScoreValues.conflicts,
      ),
      filters.selectedRegions,
      (entry) => entry.regionTags,
    ),
    filters.selectedConflictsMilestonesValues,
  );
}

export function visibleMilestones<
  T extends {
    fameScore: number;
    slug: string;
    regionTags: Region[];
    category: MilestoneCategory;
  },
>(milestones: T[], filters: ActiveFilters): T[] {
  return filterByMilestoneCategoryGroup(
    filterByRegion(
      milestones.filter(
        (milestone) =>
          filters.surfacedSlugs?.has(milestone.slug) ||
          milestone.fameScore >= filters.fameScoreValues.milestones,
      ),
      filters.selectedRegions,
      (milestone) => milestone.regionTags,
    ),
    filters.selectedConflictsMilestonesValues,
  );
}
