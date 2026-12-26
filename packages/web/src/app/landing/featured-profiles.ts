import {
  CONFLICT_COLOR,
  DOMAIN_COLORS,
  MILESTONE_CATEGORY_GROUP_COLORS,
} from '../../shared/config';
import { formatYear, formatYearRange } from '../../shared/lib/date';
import { m } from '../../shared/paraglide/messages.js';

export interface FeaturedProfile {
  slug: string;
  kind: 'person' | 'conflict' | 'milestone';
  name: () => string;
  hook: () => string;
  dates: () => string;
  color: string;
}

// Hand-curated static grid spanning Antiquity through the 20th century and all
// three lanes (People, Conflicts, Milestones). Verified by featured-profiles.test.ts
// to exist with `hasProfile: true` in both EN and RU `marks.core` datasets.
export const FEATURED_PROFILES: readonly FeaturedProfile[] = [
  {
    slug: 'cleopatra',
    kind: 'person',
    name: m['landingFeatured.cleopatra.name'],
    hook: m['landingFeatured.cleopatra.hook'],
    dates: () => formatYearRange(-68, -29),
    color: DOMAIN_COLORS.institutions,
  },
  {
    slug: 'founding-of-baghdad',
    kind: 'milestone',
    name: m['landingFeatured.founding-of-baghdad.name'],
    hook: m['landingFeatured.founding-of-baghdad.hook'],
    dates: () => formatYear(762),
    color: MILESTONE_CATEGORY_GROUP_COLORS['social-culture'],
  },
  {
    slug: 'genghis-khan',
    kind: 'person',
    name: m['landingFeatured.genghis-khan.name'],
    hook: m['landingFeatured.genghis-khan.hook'],
    dates: () => formatYearRange(1162, 1227),
    color: DOMAIN_COLORS.institutions,
  },
  {
    slug: 'leonardo-da-vinci',
    kind: 'person',
    name: m['landingFeatured.leonardo-da-vinci.name'],
    hook: m['landingFeatured.leonardo-da-vinci.hook'],
    dates: () => formatYearRange(1452, 1519),
    color: DOMAIN_COLORS['science-technology'],
  },
  {
    slug: 'isaac-newton',
    kind: 'person',
    name: m['landingFeatured.isaac-newton.name'],
    hook: m['landingFeatured.isaac-newton.hook'],
    dates: () => formatYearRange(1643, 1727),
    color: DOMAIN_COLORS['science-technology'],
  },
  {
    slug: 'french-revolution',
    kind: 'conflict',
    name: m['landingFeatured.french-revolution.name'],
    hook: m['landingFeatured.french-revolution.hook'],
    dates: () => formatYearRange(1789, 1799),
    color: CONFLICT_COLOR,
  },
  {
    slug: 'ludwig-van-beethoven',
    kind: 'person',
    name: m['landingFeatured.ludwig-van-beethoven.name'],
    hook: m['landingFeatured.ludwig-van-beethoven.hook'],
    dates: () => formatYearRange(1770, 1827),
    color: DOMAIN_COLORS.arts,
  },
  {
    slug: 'periodic-table',
    kind: 'milestone',
    name: m['landingFeatured.periodic-table.name'],
    hook: m['landingFeatured.periodic-table.hook'],
    dates: () => formatYear(1869),
    color: MILESTONE_CATEGORY_GROUP_COLORS['science-innovation'],
  },
  {
    slug: 'world-war-ii',
    kind: 'conflict',
    name: m['landingFeatured.world-war-ii.name'],
    hook: m['landingFeatured.world-war-ii.hook'],
    dates: () => formatYearRange(1939, 1945),
    color: CONFLICT_COLOR,
  },
];
