import { expect, test } from 'vitest';
import { DOMAIN_COLORS, EVENT_CATEGORY_GROUP_COLORS } from '../../config';
import type { HistoricalEvent, MarkDataset, Person } from '../../types';
import { entityColor, findEntity, type TimelineEntity } from './entity';

const person: Person = {
  id: 'p1',
  slug: 'ada-lovelace',
  name: 'Ada Lovelace',
  lifespan: { start: { year: 1815 }, end: { year: 1852 } },
  occupationDomain: 'science-technology',
  regionTags: ['northern-europe'],
  fameScore: 95,
  tagline: 'English mathematician',
};

const conflictEvent: HistoricalEvent = {
  id: 'c1',
  slug: 'korean-war',
  name: 'Korean War',
  period: { start: { year: 1950 }, end: { year: 1953 } },
  categoryGroup: 'conflicts',
  regionTags: ['eastern-asia'],
  fameScore: 90,
  tagline: 'War on the Korean peninsula',
};

const scienceEvent: HistoricalEvent = {
  id: 'm1',
  slug: 'printing-press',
  name: 'Printing press',
  at: { year: 1440 },
  categoryGroup: 'science-innovation',
  regionTags: ['western-europe'],
  fameScore: 98,
  tagline: 'Movable type printing',
};

const dataset: MarkDataset = {
  people: [person],
  events: [conflictEvent, scienceEvent],
};

test('findEntity resolves by slug across both lanes and returns null when absent', () => {
  expect(findEntity(dataset, { slug: 'ada-lovelace' })).toEqual({
    entityType: 'person',
    entity: person,
  });
  expect(findEntity(dataset, { slug: 'korean-war' })).toEqual({
    entityType: 'event',
    entity: conflictEvent,
  });
  expect(findEntity(dataset, { slug: 'printing-press' })).toEqual({
    entityType: 'event',
    entity: scienceEvent,
  });
  expect(findEntity(dataset, { slug: 'unknown' })).toBeNull();
});

test('findEntity resolves by SelectedEntityRef within the named lane only', () => {
  expect(findEntity(dataset, { id: 'c1', entityType: 'event' })).toEqual({
    entityType: 'event',
    entity: conflictEvent,
  });
  expect(findEntity(dataset, { id: 'c1', entityType: 'person' })).toBeNull();
});

test('entityColor derives the canonical lane/group color for each TimelineEntity', () => {
  const entities: TimelineEntity[] = [
    { entityType: 'person', entity: person },
    { entityType: 'event', entity: conflictEvent },
    { entityType: 'event', entity: scienceEvent },
  ];
  expect(entities.map(entityColor)).toEqual([
    DOMAIN_COLORS['science-technology'],
    EVENT_CATEGORY_GROUP_COLORS.conflicts,
    EVENT_CATEGORY_GROUP_COLORS['science-innovation'],
  ]);
});
