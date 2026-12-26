import { entityLinkSearch } from '../lib/entity';
import { getLocale } from '../paraglide/runtime.js';
import { entryPageHref, profilePageHref } from './routes';

function siblingLocale(): 'en' | 'ru' {
  return getLocale() === 'ru' ? 'en' : 'ru';
}

// On the Global Timeline, preserve `?e=<slug>` across language switches.
export function switchLanguageHref(entitySlug: string | null): string {
  const base = siblingLocale() === 'ru' ? '/ru/timeline/' : '/timeline/';
  if (entitySlug) return base + entityLinkSearch(entitySlug);
  return base;
}

// On a Profile Page, switch directly to the sibling locale's Profile Page when
// available, or fall back to that locale's Overview Page for the same entity.
export function switchLanguageProfileHref(
  slug: string,
  hasSiblingProfile: boolean,
): string {
  const targetLocale = siblingLocale();
  if (hasSiblingProfile) {
    return profilePageHref(slug, targetLocale);
  }
  return entryPageHref(slug, targetLocale);
}

// On an Overview Page (`/entry/?s=<slug>`), switch to the sibling locale's
// Overview Page; if the target locale has a curated Profile for `<slug>`, that
// route auto-redirects to `/<slug>/` or `/ru/<slug>/`.
export function switchLanguageEntryHref(slug: string): string {
  return entryPageHref(slug, siblingLocale());
}
