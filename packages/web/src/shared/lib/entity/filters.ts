import type { ConflictsMilestonesFilterValue } from '../../config';
import {
  isGlobalTimelineEligible,
  type MilestoneCategoryGroup,
  type OccupationDomain,
  type Region,
} from '../../types';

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

// Milestones-only: filters at the group level. 'conflicts' never equals a
// group, so it has no effect here.
export function filterByMilestoneCategoryGroup<
  T extends { categoryGroup: MilestoneCategoryGroup },
>(items: T[], selectedValues: ConflictsMilestonesFilterValue[]): T[] {
  if (selectedValues.length === 0) return items;
  return items.filter((item) => selectedValues.includes(item.categoryGroup));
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

// Multi-select filter choices shared between the Filters Panel and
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

// Every filter that narrows what the Global Timeline lanes draw: L1+L2
// (Legendary + Mainstream) curated Profiles only, narrowed by active
// Occupation, Region, and Conflicts & Milestones selections, plus at most one
// `pinnedSlug` from `/timeline/?e=<slug>` which stays visible even if
// Specialized/Deep Cut, unprofiled, or excluded by active filters.
export interface ActiveFilters extends TimelineFilterSelection {
  pinnedSlug?: string | null;
}

export function buildActiveFilters(
  selection: TimelineFilterSelection = EMPTY_FILTER_SELECTION,
  pinnedSlug?: string | null,
): ActiveFilters {
  return {
    selectedDomains: selection.selectedDomains,
    selectedRegions: selection.selectedRegions,
    selectedConflictsMilestonesValues:
      selection.selectedConflictsMilestonesValues,
    ...(pinnedSlug ? { pinnedSlug } : {}),
  };
}

export function visiblePeople<
  T extends {
    slug: string;
    fameScore: number;
    hasProfile?: true;
    occupationDomain: OccupationDomain;
    regionTags: Region[];
  },
>(people: T[], filters: ActiveFilters): T[] {
  const eligible = filterByRegion(
    filterByOccupationDomain(
      people.filter((person) => isGlobalTimelineEligible(person, 'people')),
      filters.selectedDomains,
    ),
    filters.selectedRegions,
    (person) => person.regionTags,
  );
  if (!filters.pinnedSlug) return eligible;
  if (eligible.some((person) => person.slug === filters.pinnedSlug)) {
    return eligible;
  }
  const pinned = people.find((person) => person.slug === filters.pinnedSlug);
  return pinned ? [...eligible, pinned] : eligible;
}

export function visibleConflicts<
  T extends {
    slug: string;
    fameScore: number;
    hasProfile?: true;
    regionTags: Region[];
  },
>(conflicts: T[], filters: ActiveFilters): T[] {
  const eligible = filterConflictsByFilterValues(
    filterByRegion(
      conflicts.filter((entry) => isGlobalTimelineEligible(entry, 'conflicts')),
      filters.selectedRegions,
      (entry) => entry.regionTags,
    ),
    filters.selectedConflictsMilestonesValues,
  );
  if (!filters.pinnedSlug) return eligible;
  if (eligible.some((entry) => entry.slug === filters.pinnedSlug)) {
    return eligible;
  }
  const pinned = conflicts.find((entry) => entry.slug === filters.pinnedSlug);
  return pinned ? [...eligible, pinned] : eligible;
}

export function visibleMilestones<
  T extends {
    slug: string;
    fameScore: number;
    hasProfile?: true;
    regionTags: Region[];
    categoryGroup: MilestoneCategoryGroup;
  },
>(milestones: T[], filters: ActiveFilters): T[] {
  const eligible = filterByMilestoneCategoryGroup(
    filterByRegion(
      milestones.filter((milestone) =>
        isGlobalTimelineEligible(milestone, 'milestones'),
      ),
      filters.selectedRegions,
      (milestone) => milestone.regionTags,
    ),
    filters.selectedConflictsMilestonesValues,
  );
  if (!filters.pinnedSlug) return eligible;
  if (eligible.some((milestone) => milestone.slug === filters.pinnedSlug)) {
    return eligible;
  }
  const pinned = milestones.find(
    (milestone) => milestone.slug === filters.pinnedSlug,
  );
  return pinned ? [...eligible, pinned] : eligible;
}
