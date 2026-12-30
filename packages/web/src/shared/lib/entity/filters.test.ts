import { expect, test } from 'vitest';
import type { ConflictsMilestonesFilterValue } from '../../config';
import type { MilestoneCategoryGroup, Region } from '../../types';
import {
  buildActiveFilters,
  EMPTY_FILTER_SELECTION,
  filterByMilestoneCategoryGroup,
  filterByOccupationDomain,
  filterByRegion,
  filterConflictsByFilterValues,
  visibleConflicts,
  visibleMilestones,
  visiblePeople,
} from './filters';

test('filterByOccupationDomain returns items unchanged when no domains are selected', () => {
  const items = [
    { id: 'a', occupationDomain: 'arts' as const },
    { id: 'b', occupationDomain: 'sports' as const },
  ];
  expect(filterByOccupationDomain(items, [])).toEqual(items);
});

test('filterByOccupationDomain keeps only items whose domain is selected', () => {
  const items = [
    { id: 'a', occupationDomain: 'arts' as const },
    { id: 'b', occupationDomain: 'sports' as const },
    { id: 'c', occupationDomain: 'humanities' as const },
  ];
  expect(
    filterByOccupationDomain(items, ['arts']).map((item) => item.id),
  ).toEqual(['a']);
});

test('filterByOccupationDomain unions multiple selected domains (OR)', () => {
  const items = [
    { id: 'a', occupationDomain: 'arts' as const },
    { id: 'b', occupationDomain: 'sports' as const },
    { id: 'c', occupationDomain: 'humanities' as const },
  ];
  expect(
    filterByOccupationDomain(items, ['arts', 'sports']).map((item) => item.id),
  ).toEqual(['a', 'b']);
});

// filterByRegion — one shared filter across all three lanes. Takes a
// regionsOf accessor rather than requiring `regionTags: Region[]` directly
// on the item type, so it stays shape-agnostic across the three lanes'
// entity types — these tests fix the accessor to a plain `regionTags` field.
interface RegionFixture {
  id: string;
  regionTags: Region[];
}
const regionsOf = (item: RegionFixture) => item.regionTags;

test('filterByRegion returns items unchanged when no regions are selected', () => {
  const items: RegionFixture[] = [
    { id: 'a', regionTags: ['western-europe'] },
    { id: 'b', regionTags: [] },
  ];
  expect(filterByRegion(items, [], regionsOf)).toEqual(items);
});

test('filterByRegion keeps only items tagged with a selected region', () => {
  const items: RegionFixture[] = [
    { id: 'a', regionTags: ['western-europe'] },
    { id: 'b', regionTags: ['northern-africa'] },
    { id: 'c', regionTags: [] },
  ];
  expect(
    filterByRegion(items, ['western-europe'], regionsOf).map((item) => item.id),
  ).toEqual(['a']);
});

test('filterByRegion unions multiple selected regions (OR) and matches any tag in a multi-tag item', () => {
  const items: RegionFixture[] = [
    { id: 'a', regionTags: ['western-europe', 'northern-africa'] },
    { id: 'b', regionTags: ['northern-america'] },
    { id: 'c', regionTags: ['southern-asia'] },
  ];
  expect(
    filterByRegion(
      items,
      ['northern-africa', 'northern-america'],
      regionsOf,
    ).map((item) => item.id),
  ).toEqual(['a', 'b']);
});

test('filterByRegion excludes an item with no region tags once a filter is active', () => {
  const items: RegionFixture[] = [{ id: 'a', regionTags: [] }];
  expect(filterByRegion(items, ['western-europe'], regionsOf)).toHaveLength(0);
});

// filterByMilestoneCategoryGroup / filterConflictsByFilterValues — the
// sidebar's "Conflicts & Milestones" section is one shared multi-select
// (ConflictsMilestonesFilterValue[]: 'conflicts' + the 2 MilestoneCategoryGroup
// values), applied differently per lane.
interface MilestoneGroupFixture {
  id: string;
  categoryGroup: MilestoneCategoryGroup;
}

test('filterByMilestoneCategoryGroup returns items unchanged when no values are selected', () => {
  const items: MilestoneGroupFixture[] = [
    { id: 'a', categoryGroup: 'science-innovation' },
  ];
  expect(filterByMilestoneCategoryGroup(items, [])).toEqual(items);
});

test('filterByMilestoneCategoryGroup excludes items from a non-selected group', () => {
  const items: MilestoneGroupFixture[] = [
    { id: 'a', categoryGroup: 'science-innovation' },
    { id: 'b', categoryGroup: 'social-culture' },
  ];
  expect(
    filterByMilestoneCategoryGroup(items, ['science-innovation']).map(
      (item) => item.id,
    ),
  ).toEqual(['a']);
});

test('filterByMilestoneCategoryGroup unions multiple selected groups (OR)', () => {
  const items: MilestoneGroupFixture[] = [
    { id: 'a', categoryGroup: 'science-innovation' },
    { id: 'b', categoryGroup: 'social-culture' },
    { id: 'c', categoryGroup: 'social-culture' },
  ];
  expect(
    filterByMilestoneCategoryGroup(items, [
      'science-innovation',
      'social-culture',
    ]).map((item) => item.id),
  ).toEqual(['a', 'b', 'c']);
});

test("filterByMilestoneCategoryGroup ignores a selected 'conflicts' sentinel — never matches a MilestoneCategoryGroup", () => {
  const items: MilestoneGroupFixture[] = [
    { id: 'a', categoryGroup: 'science-innovation' },
  ];
  const selectedValues: ConflictsMilestonesFilterValue[] = ['conflicts'];
  expect(filterByMilestoneCategoryGroup(items, selectedValues)).toEqual([]);
});

test('filterConflictsByFilterValues returns items unchanged when no values are selected', () => {
  const items = [{ id: 'a' }, { id: 'b' }];
  expect(filterConflictsByFilterValues(items, [])).toEqual(items);
});

test("filterConflictsByFilterValues keeps items when 'conflicts' is selected", () => {
  const items = [{ id: 'a' }, { id: 'b' }];
  const selectedValues: ConflictsMilestonesFilterValue[] = ['conflicts'];
  expect(filterConflictsByFilterValues(items, selectedValues)).toEqual(items);
});

test("filterConflictsByFilterValues excludes items when a non-empty selection omits 'conflicts'", () => {
  const items = [{ id: 'a' }, { id: 'b' }];
  const selectedValues: ConflictsMilestonesFilterValue[] = [
    'science-innovation',
  ];
  expect(filterConflictsByFilterValues(items, selectedValues)).toEqual([]);
});

test('visible* keeps L1+L2 curated Profiles only and always pins pinnedSlug even when Specialized, unprofiled, or filtered out', () => {
  const people = [
    {
      slug: 'leo',
      fameScore: 95,
      hasProfile: true as const,
      occupationDomain: 'arts' as const,
      regionTags: ['southern-europe' as Region],
    },
    {
      slug: 'specialized-profiled',
      fameScore: 86,
      hasProfile: true as const,
      occupationDomain: 'science-technology' as const,
      regionTags: ['northern-europe' as Region],
    },
    {
      slug: 'babbage',
      fameScore: 84,
      occupationDomain: 'science-technology' as const,
      regionTags: ['northern-europe' as Region],
    },
  ];
  const conflicts = [
    {
      slug: 'ww1',
      fameScore: 90,
      hasProfile: true as const,
      regionTags: ['western-europe' as Region],
    },
    {
      slug: 'specialized-war',
      fameScore: 80,
      hasProfile: true as const,
      regionTags: ['eastern-asia' as Region],
    },
    {
      slug: 'minor-war',
      fameScore: 70,
      regionTags: ['eastern-asia' as Region],
    },
  ];
  const milestones = [
    {
      slug: 'printing',
      fameScore: 90,
      hasProfile: true as const,
      categoryGroup: 'science-innovation' as const,
      regionTags: ['western-europe' as Region],
    },
    {
      slug: 'specialized-ms',
      fameScore: 78,
      hasProfile: true as const,
      categoryGroup: 'social-culture' as const,
      regionTags: ['southern-asia' as Region],
    },
    {
      slug: 'unprofiled-ms',
      fameScore: 84,
      categoryGroup: 'social-culture' as const,
      regionTags: ['southern-asia' as Region],
    },
  ];

  expect(
    visiblePeople(people, buildActiveFilters()).map((p) => p.slug),
  ).toEqual(['leo']);
  expect(
    visibleConflicts(conflicts, buildActiveFilters()).map((c) => c.slug),
  ).toEqual(['ww1']);
  expect(
    visibleMilestones(milestones, buildActiveFilters()).map((m) => m.slug),
  ).toEqual(['printing']);

  // pinnedSlug surfaces a Specialized profiled entity
  expect(
    visiblePeople(
      people,
      buildActiveFilters(EMPTY_FILTER_SELECTION, 'specialized-profiled'),
    ).map((p) => p.slug),
  ).toEqual(['leo', 'specialized-profiled']);

  // pinnedSlug surfaces an unprofiled entity even when active filters exclude it
  const pinnedFilters = buildActiveFilters(
    {
      ...EMPTY_FILTER_SELECTION,
      selectedDomains: ['arts'],
      selectedRegions: ['southern-europe'],
      selectedConflictsMilestonesValues: ['conflicts'],
    },
    'babbage',
  );
  expect(visiblePeople(people, pinnedFilters).map((p) => p.slug)).toEqual([
    'leo',
    'babbage',
  ]);

  // pinnedSlug also surfaces a filtered-out unprofiled milestone
  const pinnedMsFilters = buildActiveFilters(
    {
      ...EMPTY_FILTER_SELECTION,
      selectedConflictsMilestonesValues: ['conflicts'],
    },
    'unprofiled-ms',
  );
  expect(
    visibleMilestones(milestones, pinnedMsFilters).map((m) => m.slug),
  ).toEqual(['unprofiled-ms']);
});
