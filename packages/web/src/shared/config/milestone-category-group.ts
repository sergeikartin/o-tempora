import { m } from '../paraglide/messages.js';
import type { MilestoneCategoryGroup } from '../types';

// Mirrors design-tokens.md's Milestone Category Palette. References the CSS
// custom properties in app/global.css's :root rather than repeating hex;
// SVG presentation attributes and DOM consumers share it. Lives in
// shared/config because both the Milestones lane and the Filters Panel pills
// (swatch) need it.
export const MILESTONE_CATEGORY_GROUP_COLORS: Record<
  MilestoneCategoryGroup,
  string
> = {
  'science-innovation': 'var(--color-milestone-science-innovation)',
  'social-culture': 'var(--color-milestone-social-culture)',
};

export const MILESTONE_CATEGORY_GROUP_LABELS: Record<
  MilestoneCategoryGroup,
  string
> = {
  'science-innovation':
    m['taxonomy.milestone-category-group.science-innovation'](),
  'social-culture': m['taxonomy.milestone-category-group.social-culture'](),
};
