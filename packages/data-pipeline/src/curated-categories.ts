import type { EventCategoryGroup } from '@o-tempora/shared-types';

// Events lane's curation taxonomy, matching `data/raw/events-curated.raw.json`
// (`meta.categories`). Simplified to `EventCategoryGroup` when building the
// shipped web dataset.
export const EVENT_CATEGORIES = [
  'war',
  'military-operation',
  'revolution',
  'rebellion',
  'coup-d-etat',
  'war-of-independence',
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

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const EVENT_CATEGORY_TO_GROUP: Record<
  EventCategory,
  EventCategoryGroup
> = {
  war: 'conflicts',
  'military-operation': 'conflicts',
  revolution: 'conflicts',
  rebellion: 'conflicts',
  'coup-d-etat': 'conflicts',
  'war-of-independence': 'conflicts',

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
