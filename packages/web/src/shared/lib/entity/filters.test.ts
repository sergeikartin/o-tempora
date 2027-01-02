import { expect, test } from 'vitest';
import type { EventCategoryGroup, Region } from '../../types';
import {
  buildActiveFilters,
  EMPTY_FILTER_SELECTION,
  filterByEventCategoryGroup,
  filterByOccupationDomain,
  filterByRegion,
  visibleEvents,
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

interface EventGroupFixture {
  id: string;
  categoryGroup: EventCategoryGroup;
}

test('filterByEventCategoryGroup returns items unchanged when no groups are selected', () => {
  const items: EventGroupFixture[] = [
    { id: 'a', categoryGroup: 'conflicts' },
    { id: 'b', categoryGroup: 'science-innovation' },
  ];
  expect(filterByEventCategoryGroup(items, [])).toEqual(items);
});

test('filterByEventCategoryGroup keeps only items in selected groups (OR)', () => {
  const items: EventGroupFixture[] = [
    { id: 'a', categoryGroup: 'conflicts' },
    { id: 'b', categoryGroup: 'science-innovation' },
    { id: 'c', categoryGroup: 'social-culture' },
  ];
  expect(
    filterByEventCategoryGroup(items, ['conflicts']).map((item) => item.id),
  ).toEqual(['a']);
  expect(
    filterByEventCategoryGroup(items, [
      'science-innovation',
      'social-culture',
    ]).map((item) => item.id),
  ).toEqual(['b', 'c']);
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
  const events = [
    {
      slug: 'ww1',
      fameScore: 90,
      hasProfile: true as const,
      categoryGroup: 'conflicts' as const,
      regionTags: ['western-europe' as Region],
    },
    {
      slug: 'printing',
      fameScore: 90,
      hasProfile: true as const,
      categoryGroup: 'science-innovation' as const,
      regionTags: ['western-europe' as Region],
    },
    {
      slug: 'specialized-war',
      fameScore: 80,
      hasProfile: true as const,
      categoryGroup: 'conflicts' as const,
      regionTags: ['eastern-asia' as Region],
    },
    {
      slug: 'unprofiled-event',
      fameScore: 84,
      categoryGroup: 'social-culture' as const,
      regionTags: ['southern-asia' as Region],
    },
    {
      slug: 'roman-empire',
      fameScore: 95,
      hasProfile: true as const,
      isBackdrop: true as const,
      categoryGroup: 'social-culture' as const,
      regionTags: ['southern-europe' as Region],
    },
  ];

  expect(
    visiblePeople(people, buildActiveFilters()).map((p) => p.slug),
  ).toEqual(['leo']);
  expect(
    visibleEvents(events, buildActiveFilters()).map((e) => e.slug),
  ).toEqual(['ww1', 'printing']);

  // pinnedSlug surfaces a backdrop polity/era excluded from the default view
  expect(
    visibleEvents(
      events,
      buildActiveFilters(EMPTY_FILTER_SELECTION, 'roman-empire'),
    ).map((e) => e.slug),
  ).toEqual(['ww1', 'printing', 'roman-empire']);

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
      selectedEventGroups: ['conflicts'],
    },
    'babbage',
  );
  expect(visiblePeople(people, pinnedFilters).map((p) => p.slug)).toEqual([
    'leo',
    'babbage',
  ]);

  // pinnedSlug also surfaces a filtered-out unprofiled event
  const pinnedEventFilters = buildActiveFilters(
    {
      ...EMPTY_FILTER_SELECTION,
      selectedEventGroups: ['conflicts'],
    },
    'unprofiled-event',
  );
  expect(visibleEvents(events, pinnedEventFilters).map((e) => e.slug)).toEqual([
    'ww1',
    'unprofiled-event',
  ]);
});
