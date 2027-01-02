import { renderHook } from '@testing-library/react';
import { expect, test } from 'vitest';
import type {
  HistoricalEvent,
  MarkDataset,
  Person,
} from '../../../shared/types';
import { useTimelineSearch } from './useTimelineSearch';

const person: Person = {
  id: 'Q868',
  slug: 'aristotle',
  name: 'Aristotle',
  lifespan: { start: { year: -383 }, end: { year: -321 } },
  occupationDomain: 'humanities',
  regionTags: ['eastern-europe'],
  fameScore: 90,
  tagline: '4th-century BCE Classical Greek philosopher and polymath',
  hasProfile: true,
};

const unprofiledPolymath: Person = {
  id: 'Q999',
  slug: 'al-biruni',
  name: 'Al-Biruni',
  lifespan: { start: { year: 973 }, end: { year: 1048 } },
  occupationDomain: 'science-technology',
  regionTags: ['central-asia'],
  fameScore: 98,
  tagline: 'Iranian polymath and scholar',
};

const conflict: HistoricalEvent = {
  id: 'Q8214',
  slug: 'korean-war',
  name: 'Korean War',
  period: { start: { year: 1950 }, end: { year: 1953 } },
  categoryGroup: 'conflicts',
  regionTags: ['eastern-asia'],
  fameScore: 85,
  tagline: 'war on the Korean peninsula',
};

const battle: HistoricalEvent = {
  id: 'Q217799',
  slug: 'battle-of-megiddo',
  name: 'Battle of Megiddo',
  at: { year: -1457 },
  categoryGroup: 'conflicts',
  regionTags: ['western-asia'],
  fameScore: 52,
  tagline: 'ancient battle',
};

const milestone: HistoricalEvent = {
  id: 'Q11042',
  slug: 'printing-press',
  name: 'Printing press',
  at: { year: 1440 },
  categoryGroup: 'science-innovation',
  regionTags: ['western-europe'],
  fameScore: 95,
  tagline: 'device for applying pressure to transfer ink onto paper',
  hasProfile: true,
};

const index: MarkDataset = {
  people: [person, unprofiledPolymath],
  events: [conflict, battle, milestone],
};

function search(query: string, customIndex: MarkDataset | null = index) {
  return renderHook(() =>
    useTimelineSearch({
      query,
      index: customIndex,
    }),
  ).result.current;
}

test('returns no results for an empty query or null index', () => {
  expect(search('')).toEqual([]);
  expect(search('aristotle', null)).toEqual([]);
});

test('matches names case-insensitively across all three lanes with no fame floor', () => {
  expect(search('WAR').map((result) => result.name)).toEqual(['Korean War']);
  expect(search('PRINTING').map((result) => result.name)).toEqual([
    'Printing press',
  ]);
  expect(search('ARISTOTLE').map((result) => result.name)).toEqual([
    'Aristotle',
  ]);
  // Includes low-fame extended entries with no Deep Cut cutoff
  expect(search('megiddo').map((result) => result.id)).toEqual([battle.id]);
});

test('matches against tagline as well as name', () => {
  expect(search('polymath').map((result) => result.id)).toEqual([
    person.id,
    unprofiledPolymath.id,
  ]);
});

test('boosts curated Profiles ahead of unprofiled entities of comparable match quality', () => {
  const results = search('polymath');
  // Aristotle (hasProfile, fame 90) beats Al-Biruni (unprofiled, fame 98) on the same tagline tier
  expect(results.map((r) => ({ id: r.id, hasProfile: r.hasProfile }))).toEqual([
    { id: person.id, hasProfile: true },
    { id: unprofiledPolymath.id, hasProfile: undefined },
  ]);
});

test('exact name match on an unprofiled entity still beats a profiled tagline match', () => {
  const customIndex: MarkDataset = {
    people: [
      {
        ...person,
        name: 'Ada Lovelace',
        slug: 'ada-lovelace',
        tagline: 'Worked with Charles Babbage',
        hasProfile: true,
      },
      {
        ...unprofiledPolymath,
        id: 'p-babbage',
        name: 'Charles Babbage',
        slug: 'charles-babbage',
        tagline: 'English inventor',
      },
    ],
    events: [],
  };
  expect(search('Charles Babbage', customIndex).map((r) => r.slug)).toEqual([
    'charles-babbage',
    'ada-lovelace',
  ]);
});

test('caps results at 8, ordering curated Profiles first then Fame Score descending', () => {
  const manyPeople: Person[] = Array.from({ length: 10 }, (_, i) => ({
    ...unprofiledPolymath,
    id: `Q-${i}`,
    slug: `person-${i}`,
    name: `Scholar ${i}`,
    fameScore: 81 + i,
    ...(i === 2 ? { hasProfile: true as const } : {}),
  }));
  const results = search('scholar', {
    people: manyPeople,
    events: [],
  });

  expect(results).toHaveLength(8);
  expect(results[0]?.id).toBe('Q-2');
  expect(results[0]?.hasProfile).toBe(true);
  expect(results.slice(1).map((r) => r.fameScore)).toEqual([
    90, 89, 88, 87, 86, 85, 84,
  ]);
});
