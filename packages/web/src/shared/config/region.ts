import { m } from '../paraglide/messages.js';
import type { Region } from '../types';

export const MACRO_REGIONS = [
  'europe',
  'asia',
  'africa',
  'americas',
  'oceania',
] as const;

export type MacroRegion = (typeof MACRO_REGIONS)[number];

// UN M49 macro-region grouping of the 22 subregions so the Filters panel
// opens compactly while keeping every subregion individually filterable.
export const MACRO_REGION_SUBREGIONS: Record<MacroRegion, readonly Region[]> = {
  europe: [
    'northern-europe',
    'southern-europe',
    'eastern-europe',
    'western-europe',
  ],
  asia: [
    'eastern-asia',
    'south-eastern-asia',
    'southern-asia',
    'central-asia',
    'western-asia',
  ],
  africa: [
    'northern-africa',
    'western-africa',
    'middle-africa',
    'eastern-africa',
    'southern-africa',
  ],
  americas: [
    'northern-america',
    'central-america',
    'caribbean',
    'south-america',
  ],
  oceania: [
    'australia-and-new-zealand',
    'melanesia',
    'micronesia',
    'polynesia',
  ],
};

export const MACRO_REGION_LABELS: Record<MacroRegion, string> = {
  europe: m['taxonomy.macro-region.europe'](),
  asia: m['taxonomy.macro-region.asia'](),
  africa: m['taxonomy.macro-region.africa'](),
  americas: m['taxonomy.macro-region.americas'](),
  oceania: m['taxonomy.macro-region.oceania'](),
};

export const REGION_LABELS: Record<Region, string> = {
  'northern-europe': m['taxonomy.region.northern-europe'](),
  'southern-europe': m['taxonomy.region.southern-europe'](),
  'eastern-europe': m['taxonomy.region.eastern-europe'](),
  'western-europe': m['taxonomy.region.western-europe'](),
  'eastern-asia': m['taxonomy.region.eastern-asia'](),
  'south-eastern-asia': m['taxonomy.region.south-eastern-asia'](),
  'southern-asia': m['taxonomy.region.southern-asia'](),
  'central-asia': m['taxonomy.region.central-asia'](),
  'western-asia': m['taxonomy.region.western-asia'](),
  'northern-africa': m['taxonomy.region.northern-africa'](),
  'western-africa': m['taxonomy.region.western-africa'](),
  'middle-africa': m['taxonomy.region.middle-africa'](),
  'eastern-africa': m['taxonomy.region.eastern-africa'](),
  'southern-africa': m['taxonomy.region.southern-africa'](),
  'northern-america': m['taxonomy.region.northern-america'](),
  'central-america': m['taxonomy.region.central-america'](),
  caribbean: m['taxonomy.region.caribbean'](),
  'south-america': m['taxonomy.region.south-america'](),
  'australia-and-new-zealand': m['taxonomy.region.australia-and-new-zealand'](),
  melanesia: m['taxonomy.region.melanesia'](),
  micronesia: m['taxonomy.region.micronesia'](),
  polynesia: m['taxonomy.region.polynesia'](),
};
