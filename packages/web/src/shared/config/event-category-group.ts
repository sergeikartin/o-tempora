import { m } from '../paraglide/messages.js';
import type { EventCategoryGroup } from '../types';

// Mirrors design-tokens.md's Event Category Palette. References the CSS custom
// properties in app/global.css's :root rather than repeating hex; SVG
// presentation attributes and DOM consumers share it.
export const EVENT_CATEGORY_GROUP_COLORS: Record<EventCategoryGroup, string> = {
  conflicts: 'var(--color-event-conflicts)',
  'science-innovation': 'var(--color-event-science-innovation)',
  'social-culture': 'var(--color-event-social-culture)',
};

export const EVENT_CATEGORY_GROUP_LABELS: Record<EventCategoryGroup, string> = {
  conflicts: m['taxonomy.event-category-group.conflicts'](),
  'science-innovation': m['taxonomy.event-category-group.science-innovation'](),
  'social-culture': m['taxonomy.event-category-group.social-culture'](),
};
