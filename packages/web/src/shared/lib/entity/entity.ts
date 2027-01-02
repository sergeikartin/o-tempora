import { DOMAIN_COLORS, EVENT_CATEGORY_GROUP_COLORS } from '../../config';
import type { HistoricalEvent, MarkDataset, Person } from '../../types';
import type { SelectedEntityRef } from './ref';

export type TimelineEntity =
  | { entityType: 'person'; entity: Person }
  | { entityType: 'event'; entity: HistoricalEvent };

export function findEntity(
  datasets: MarkDataset,
  query: { slug: string } | SelectedEntityRef,
): TimelineEntity | null {
  const entityType = 'slug' in query ? undefined : query.entityType;
  const matches = (entity: { id: string; slug: string }) =>
    'slug' in query ? entity.slug === query.slug : entity.id === query.id;
  if (!entityType || entityType === 'person') {
    const entity = datasets.people.find(matches);
    if (entity) return { entityType: 'person', entity };
  }
  if (!entityType || entityType === 'event') {
    const entity = datasets.events.find(matches);
    if (entity) return { entityType: 'event', entity };
  }
  return null;
}

export function entityColor(target: TimelineEntity): string {
  switch (target.entityType) {
    case 'person':
      return DOMAIN_COLORS[target.entity.occupationDomain];
    case 'event':
      return EVENT_CATEGORY_GROUP_COLORS[target.entity.categoryGroup];
  }
}
