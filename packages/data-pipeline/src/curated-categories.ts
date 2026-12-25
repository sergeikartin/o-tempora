import type { MilestoneCategoryGroup } from '@o-tempora/shared-types';

export const CONFLICT_CATEGORIES = [
  'war',
  'military-operation',
  'revolution',
  'rebellion',
  'coup-d-etat',
  'war-of-independence',
] as const;

export type ConflictCategory = (typeof CONFLICT_CATEGORIES)[number];

// Milestones lane's curation taxonomy, taken verbatim from the hand-curated
// source's `meta.categories` (`data/raw/milestones-curated.raw.json`).
// Simplified to `MilestoneCategoryGroup` when building the shipped web dataset.
export const MILESTONE_CATEGORIES = [
  'science-theory',
  'medicine-health',
  'public-health',
  'communication',
  'media-culture',
  'transportation',
  'infrastructure',
  'landmarks',
  'everyday-technology',
  'food-agriculture',
  'expedition',
  'energy-industry',
  'society-administration',
  'culture-arts',
  'religion-mythology',
  'environment-geology',
  'commerce-finance',
  'social-movements',
  'sports-entertainment',
  'philosophy-education',
  'law-jurisprudence',
  'archaeology-anthropology',
] as const;

export type MilestoneCategory = (typeof MILESTONE_CATEGORIES)[number];

export const MILESTONE_CATEGORY_TO_GROUP: Record<
  MilestoneCategory,
  MilestoneCategoryGroup
> = {
  'science-theory': 'science-innovation',
  'medicine-health': 'science-innovation',
  communication: 'science-innovation',
  transportation: 'science-innovation',
  'everyday-technology': 'science-innovation',
  'food-agriculture': 'science-innovation',
  'energy-industry': 'science-innovation',

  'public-health': 'social-culture',
  'media-culture': 'social-culture',
  landmarks: 'social-culture',
  infrastructure: 'social-culture',
  expedition: 'social-culture',
  'society-administration': 'social-culture',
  'culture-arts': 'social-culture',
  'religion-mythology': 'social-culture',
  'environment-geology': 'social-culture',
  'commerce-finance': 'social-culture',
  'social-movements': 'social-culture',
  'sports-entertainment': 'social-culture',
  'philosophy-education': 'social-culture',
  'law-jurisprudence': 'social-culture',
  'archaeology-anthropology': 'social-culture',
};
