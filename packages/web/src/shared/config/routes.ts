import { getLocale } from '../paraglide/runtime.js';

// The landing page, timeline, Profile Pages, and Overview Page are separate
// HTML entries per locale (docs/deployment.md, docs/adr/0007, docs/adr/0015).
// Root-relative, resolved from the current URL's locale at runtime.
const isRussian = getLocale() === 'ru';

export const LANDING_HREF = isRussian ? '/ru/' : '/';

export const TIMELINE_HREF = isRussian ? '/ru/timeline/' : '/timeline/';

export const SIBLING_LANDING_HREF = isRussian ? '/' : '/ru/';

export function profilePageHref(
  slug: string,
  locale: 'en' | 'ru' = getLocale() === 'ru' ? 'ru' : 'en',
): string {
  return locale === 'ru' ? `/ru/${slug}/` : `/${slug}/`;
}

export function profilesIndexHref(
  locale: 'en' | 'ru' = getLocale() === 'ru' ? 'ru' : 'en',
): string {
  return locale === 'ru' ? '/ru/profiles/' : '/profiles/';
}

export function entryPageHref(
  slug: string,
  locale: 'en' | 'ru' = getLocale() === 'ru' ? 'ru' : 'en',
): string {
  const base = locale === 'ru' ? '/ru/entry/' : '/entry/';
  return slug ? `${base}?s=${encodeURIComponent(slug)}` : base;
}

export function entityPageHref(
  entity: { slug: string; hasProfile?: true },
  locale: 'en' | 'ru' = getLocale() === 'ru' ? 'ru' : 'en',
): string {
  return entity.hasProfile
    ? profilePageHref(entity.slug, locale)
    : entryPageHref(entity.slug, locale);
}

export function isEntryPathname(pathname: string): boolean {
  return /^(\/ru)?\/entry(\/|$)/.test(pathname);
}

export function navigateTo(href: string): void {
  window.location.assign(href);
}

export function replaceLocation(href: string): void {
  window.location.replace(href);
}
