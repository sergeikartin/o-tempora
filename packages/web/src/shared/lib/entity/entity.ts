import {
  CONFLICT_COLOR,
  DOMAIN_COLORS,
  type FameScoreLane,
  MILESTONE_CATEGORY_GROUP_COLORS,
} from '../../config';
import {
  type ConflictEntry,
  type MarkDataset,
  MILESTONE_CATEGORY_TO_GROUP,
  type Milestone,
  type Person,
} from '../../types';
import type { SelectedEntityRef } from './ref';

export type TimelineEntity =
  | { entityType: 'person'; entity: Person }
  | { entityType: 'conflict'; entity: ConflictEntry }
  | { entityType: 'milestone'; entity: Milestone };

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
  if (!entityType || entityType === 'conflict') {
    const entity = datasets.conflicts.find(matches);
    if (entity) return { entityType: 'conflict', entity };
  }
  if (!entityType || entityType === 'milestone') {
    const entity = datasets.milestones.find(matches);
    if (entity) return { entityType: 'milestone', entity };
  }
  return null;
}

export const LANE_FALLBACK_COLOR: Record<FameScoreLane, string> = {
  people: 'var(--color-domain-public-figure)',
  conflicts: 'var(--color-conflict)',
  milestones: 'var(--color-text-secondary)',
};

export function entityColor(target: TimelineEntity): string {
  switch (target.entityType) {
    case 'person':
      return DOMAIN_COLORS[target.entity.occupationDomain];
    case 'conflict':
      return CONFLICT_COLOR;
    case 'milestone':
      return MILESTONE_CATEGORY_GROUP_COLORS[
        MILESTONE_CATEGORY_TO_GROUP[target.entity.category]
      ];
  }
}
