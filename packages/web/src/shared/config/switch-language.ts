import { entityLinkSearch } from '../lib/entity';
import { getLocale } from '../paraglide/runtime.js';
import { profilePageHref } from './routes';

const isRussian = getLocale() === 'ru';

// Root-relative paths allow a switch from either locale’s subpath.
const SIBLING_TIMELINE_HREF = isRussian ? '/timeline/' : '/ru/timeline/';

export function switchLanguageHref(entitySlug: string | null): string {
  return SIBLING_TIMELINE_HREF + entityLinkSearch(entitySlug);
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
