import { expect, test } from 'vitest';
import type {
  Conflict,
  ConflictEvent,
  Milestone,
  Person,
} from '../../../shared/types';
import { buildDrawerContent } from './build-drawer-content';

const napoleon: Person = {
  id: '69880',
  slug: '69880',
  name: 'Napoleon',
  lifespan: { start: { year: 1769, month: 8 }, end: { year: 1821, month: 5 } },
  occupationDomain: 'institutions',
  regionTags: ['western-europe'],
  fameScore: 100,
  tagline: 'French military commander and emperor',
};

const koreanWar: Conflict = {
  id: 'Q8214',
  slug: 'Q8214',
  name: 'Korean War',
  period: { start: { year: 1950, month: 6 }, end: { year: 1953, month: 7 } },
  category: 'war',
  regionTags: ['eastern-asia'],
  fameScore: 350,
  tagline: 'war on the Korean peninsula',
};

const battle: ConflictEvent = {
  id: 'Q46341',
  slug: 'Q46341',
  name: 'Battle of Gettysburg',
  at: { year: 1863, month: 7 },
  category: 'war',
  regionTags: ['northern-america'],
  fameScore: 250,
  tagline: 'major battle of the American Civil War',
};

const printingPress: Milestone = {
  id: 'Q11042',
  slug: 'Q11042',
  name: 'Printing press',
  at: { year: 1440 },
  category: 'communication',
  regionTags: ['western-europe'],
  fameScore: 386,
  tagline: 'device for applying pressure to transfer ink onto paper',
};

test('person: name and tagline pass through, no dateLine (tagline already carries dates)', () => {
  const content = buildDrawerContent({
    entityType: 'person',
    entity: napoleon,
  });
  expect(content.name).toBe('Napoleon');
  expect(content.dateLine).toBeUndefined();
  expect(content.tagline).toBe('French military commander and emperor');
});

test('Conflict: no dateLine (tagline already carries dates)', () => {
  const content = buildDrawerContent({
    entityType: 'conflict',
    entity: koreanWar,
  });
  expect(content.dateLine).toBeUndefined();
});

test('ConflictEvent: no dateLine (tagline already carries dates)', () => {
  const content = buildDrawerContent({
    entityType: 'conflict',
    entity: battle,
  });
  expect(content.dateLine).toBeUndefined();
});

test('Milestone: dateLine is at.year only (year precision)', () => {
  const content = buildDrawerContent({
    entityType: 'milestone',
    entity: printingPress,
  });
  expect(content.dateLine).toBe('1440');
});

test('Milestone: approximate date is prefixed with "ca."', () => {
  const content = buildDrawerContent({
    entityType: 'milestone',
    entity: { ...printingPress, at: { year: -138 }, approximateDate: true },
  });
  expect(content.dateLine).toBe('ca. 139 BCE');
});

const blackDeath: Milestone = {
  id: 'Q42005',
  slug: 'Q42005',
  name: 'Black Death',
  period: { start: { year: 1346 }, end: { year: 1353 } },
  category: 'medicine-health',
  regionTags: ['western-europe'],
  fameScore: 84,
  tagline: '1346-1353 pandemic in Eurasia and North Africa',
};

test('Milestone: no dateLine for a period-shaped milestone (tagline already carries the range)', () => {
  const content = buildDrawerContent({
    entityType: 'milestone',
    entity: blackDeath,
  });
  expect(content.dateLine).toBeUndefined();
});

test('shows a qualifier only on the estimated end of a conflict', () => {
  const content = buildDrawerContent({
    entityType: 'conflict',
    entity: {
      ...koreanWar,
      period: { start: { year: 1950 }, end: { year: 1953, approximate: true } },
    },
  });
  expect(content.dateLine).toBe('1950 – ca. 1953');
});
