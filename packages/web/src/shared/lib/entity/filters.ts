import {
  type EventCategoryGroup,
  isGlobalTimelineEligible,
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

// Region filter shared by both lanes, applied to the raw per-lane datasets
// rather than the mapped *Item render shapes. `regionsOf` keeps it agnostic to
// the lanes' entity types. Multi-select OR, empty selection means unfiltered;
// an item with no region tags is excluded whenever any region is selected
// (GLOSSARY.md's Region).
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

// Events-only: filters at the EventCategoryGroup level (Conflicts, Science &
// Innovation, Society & Culture). Multi-select OR; empty selection means
// unfiltered.
export function filterByEventCategoryGroup<
  T extends { categoryGroup: EventCategoryGroup },
>(items: T[], selectedGroups: EventCategoryGroup[]): T[] {
  if (selectedGroups.length === 0) return items;
  return items.filter((item) => selectedGroups.includes(item.categoryGroup));
}

// Multi-select filter choices shared between the Filters Panel and
// ActiveFilters assembly. Empty arrays mean unfiltered.
export interface TimelineFilterSelection {
  selectedDomains: OccupationDomain[];
  selectedRegions: Region[];
  selectedEventGroups: EventCategoryGroup[];
}

export const EMPTY_FILTER_SELECTION: TimelineFilterSelection = {
  selectedDomains: [],
  selectedRegions: [],
  selectedEventGroups: [],
};

// Every filter that narrows what the Global Timeline lanes draw: L1+L2
// (Legendary + Mainstream) curated Profiles only, narrowed by active
// Occupation, Region, and Events selections, plus at most one `pinnedSlug`
// from `/timeline/?e=<slug>` which stays visible even if Specialized/Deep Cut,
// unprofiled, or excluded by active filters.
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
    selectedEventGroups: selection.selectedEventGroups,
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

export function visibleEvents<
  T extends {
    slug: string;
    fameScore: number;
    hasProfile?: true;
    isBackdrop?: true;
    regionTags: Region[];
    categoryGroup: EventCategoryGroup;
  },
>(events: T[], filters: ActiveFilters): T[] {
  const eligible = filterByEventCategoryGroup(
    filterByRegion(
      events.filter((event) => isGlobalTimelineEligible(event, 'events')),
      filters.selectedRegions,
      (event) => event.regionTags,
    ),
    filters.selectedEventGroups,
  );
  if (!filters.pinnedSlug) return eligible;
  if (eligible.some((event) => event.slug === filters.pinnedSlug)) {
    return eligible;
  }
  const pinned = events.find((event) => event.slug === filters.pinnedSlug);
  return pinned ? [...eligible, pinned] : eligible;
}
