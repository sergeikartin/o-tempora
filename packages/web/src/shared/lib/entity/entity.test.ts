import { expect, test } from 'vitest';
import {
  CONFLICT_COLOR,
  DOMAIN_COLORS,
  MILESTONE_CATEGORY_GROUP_COLORS,
} from '../../config';
import type {
  ConflictEntry,
  MarkDataset,
  Milestone,
  Person,
} from '../../types';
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

const conflict: ConflictEntry = {
  id: 'c1',
  slug: 'korean-war',
  name: 'Korean War',
  period: { start: { year: 1950 }, end: { year: 1953 } },
  category: 'war',
  regionTags: ['eastern-asia'],
  fameScore: 90,
  tagline: 'War on the Korean peninsula',
};

const milestone: Milestone = {
  id: 'm1',
  slug: 'printing-press',
  name: 'Printing press',
  at: { year: 1440 },
  category: 'communication',
  regionTags: ['western-europe'],
  fameScore: 98,
  tagline: 'Movable type printing',
};

const dataset: MarkDataset = {
  people: [person],
  conflicts: [conflict],
  milestones: [milestone],
};

test('findEntity resolves by slug across all lanes and returns null when absent', () => {
  expect(findEntity(dataset, { slug: 'ada-lovelace' })).toEqual({
    entityType: 'person',
    entity: person,
  });
  expect(findEntity(dataset, { slug: 'korean-war' })).toEqual({
    entityType: 'conflict',
    entity: conflict,
  });
  expect(findEntity(dataset, { slug: 'printing-press' })).toEqual({
    entityType: 'milestone',
    entity: milestone,
  });
  expect(findEntity(dataset, { slug: 'unknown' })).toBeNull();
});

test('findEntity resolves by SelectedEntityRef within the named lane only', () => {
  expect(findEntity(dataset, { id: 'c1', entityType: 'conflict' })).toEqual({
    entityType: 'conflict',
    entity: conflict,
  });
  expect(findEntity(dataset, { id: 'c1', entityType: 'person' })).toBeNull();
});

test('entityColor derives the canonical lane/group color for each TimelineEntity', () => {
  const entities: TimelineEntity[] = [
    { entityType: 'person', entity: person },
    { entityType: 'conflict', entity: conflict },
    { entityType: 'milestone', entity: milestone },
  ];
  expect(entities.map(entityColor)).toEqual([
    DOMAIN_COLORS['science-technology'],
    CONFLICT_COLOR,
    MILESTONE_CATEGORY_GROUP_COLORS['science-innovation'],
  ]);
});
