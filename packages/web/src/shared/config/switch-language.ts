import { type EraRange, entityLinkSearch, eraRangeSearch } from '../lib/entity';
import { getLocale } from '../paraglide/runtime.js';
import { profilePageHref } from './routes';

const isRussian = getLocale() === 'ru';

// Root-relative paths allow a switch from either locale’s subpath.
const SIBLING_TIMELINE_HREF = isRussian ? '/timeline/' : '/ru/timeline/';

export function switchLanguageHref(
  entitySlug: string | null,
  eraRange: EraRange | null = null,
): string {
  if (entitySlug) return SIBLING_TIMELINE_HREF + entityLinkSearch(entitySlug);
  if (eraRange !== null)
    return SIBLING_TIMELINE_HREF + eraRangeSearch(eraRange);
  return SIBLING_TIMELINE_HREF;
}

// On a Profile Page, switch directly to the sibling locale's Profile Page when
// available, or fall back to that locale's timeline framed on the entity.
export function switchLanguageProfileHref(
  slug: string,
  hasSiblingProfile: boolean,
): string {
  if (hasSiblingProfile) {
    return profilePageHref(slug, isRussian ? 'en' : 'ru');
  }
  return switchLanguageHref(slug);
}
