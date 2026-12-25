import { DETAIL_LEVEL_FAME_SCORE_FLOORS } from '@o-tempora/shared-types';
import { m } from '../paraglide/messages.js';

export const ZOOM_MIN_YEARS = 50;
export const ZOOM_MAX_YEARS = 250;

export const DEFAULT_VIEWPORT_START_YEAR = 1740;
export const DEFAULT_VIEWPORT_END_YEAR = 1860;

export const PAN_MIN_YEAR = -801;

// The desktop detail drawer's width (DetailPanel.module.css's .panel), exposed
// to TimelineCanvas as `--detail-drawer-width`.
export const DETAIL_DRAWER_WIDTH_PX = 440;

export const FAME_SCORE_LANES = ['people', 'conflicts', 'milestones'] as const;
export type FameScoreLane = (typeof FAME_SCORE_LANES)[number];

// Detail Level: a 4-position preset that sets all three fame-score floors at
// once and is also the pipeline's network-loading boundary (GLOSSARY.md's
// Detail Level, docs/adr/0006-detail-level-merges-data-depth-and-payload-tier.md).
export type DetailLevelId =
  | 'legendary'
  | 'mainstream'
  | 'specialized'
  | 'deep-cut';

export interface DetailLevel {
  id: DetailLevelId;
  label: string;
  description: string;
  values: Record<FameScoreLane, number>;
}

function detailLevel(
  id: DetailLevelId,
  label: string,
  description: string,
  index: 0 | 1 | 2 | 3,
): DetailLevel {
  return {
    id,
    label,
    description,
    values: {
      people: DETAIL_LEVEL_FAME_SCORE_FLOORS.people[index],
      conflicts: DETAIL_LEVEL_FAME_SCORE_FLOORS.conflicts[index],
      milestones: DETAIL_LEVEL_FAME_SCORE_FLOORS.milestones[index],
    },
  };
}

export const DETAIL_LEVELS: readonly [
  DetailLevel,
  DetailLevel,
  DetailLevel,
  DetailLevel,
] = [
  detailLevel(
    'legendary',
    m['taxonomy.detail-level.legendary'](),
    m['detailLevelDescription.legendary'](),
    0,
  ),
  detailLevel(
    'mainstream',
    m['taxonomy.detail-level.mainstream'](),
    m['detailLevelDescription.mainstream'](),
    1,
  ),
  detailLevel(
    'specialized',
    m['taxonomy.detail-level.specialized'](),
    m['detailLevelDescription.specialized'](),
    2,
  ),
  detailLevel(
    'deep-cut',
    m['taxonomy.detail-level.deep-cut'](),
    m['detailLevelDescription.deep-cut'](),
    3,
  ),
];

export const DEFAULT_DETAIL_LEVEL: DetailLevel = DETAIL_LEVELS[1];
