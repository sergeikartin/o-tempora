import { getLocale } from '../paraglide/runtime.js';

export type AppLocale = 'en' | 'ru';

const ENTITY_PARAM = 'e';
const ENTRY_SLUG_PARAM = 's';

// The landing page, timeline, Profiles directory, Profile Pages, and Overview
// Page are separate HTML entries per locale (docs/deployment.md, docs/adr/0007,
// docs/adr/0015). Every builder reads the active locale dynamically at call
// time so SSR and tests never freeze stale hrefs at import time.
function activeLocale(): AppLocale {
  return getLocale() === 'ru' ? 'ru' : 'en';
}

function siblingLocale(locale: AppLocale = activeLocale()): AppLocale {
  return locale === 'ru' ? 'en' : 'ru';
}

// A Profile Anchor: the URL fragment `#moment-<n>` or `#fact-<n>` that names
// one Key Moment or Interesting Fact of the opened Profile, counted from 1.
// Only the Landing Page writes it; the Entity Link itself stays one slug.
export type ProfileAnchorKind = 'moment' | 'fact';

export interface ProfileAnchor {
  kind: ProfileAnchorKind;
  index: number;
}

export type ProfileOrEntryRoute =
  | { kind: 'entry'; slug: string }
  | { kind: 'profile'; slug: string };

// The first non-empty slug; a link that repeats the param opens only that one.
export function readEntityLinkSlug(search: string): string | null {
  return new URLSearchParams(search).getAll(ENTITY_PARAM).find(Boolean) ?? null;
}

export function readEntrySlug(search: string): string | null {
  return (
    new URLSearchParams(search)
      .getAll(ENTRY_SLUG_PARAM)
      .map((s) => s.trim())
      .find(Boolean) ?? null
  );
}

// `search` with the entity param replaced by `slug` (null removes it), every
// other param left untouched.
export function entityLinkSearch(slug: string | null, search = ''): string {
  const params = new URLSearchParams(search);
  params.delete(ENTITY_PARAM);
  if (slug) params.append(ENTITY_PARAM, slug);
  const next = params.toString();
  return next ? `?${next}` : '';
}

export function entityLinkHash(anchor: ProfileAnchor | undefined): string {
  return anchor ? `#${anchor.kind}-${anchor.index}` : '';
}

export function readEntityLinkAnchor(hash: string): ProfileAnchor | null {
  const match = /^#(moment|fact)-([1-9]\d*)$/.exec(hash);
  if (!match) return null;
  return { kind: match[1] as ProfileAnchorKind, index: Number(match[2]) };
}

export function landingHref(locale: AppLocale = activeLocale()): string {
  return locale === 'ru' ? '/ru/' : '/';
}

export function timelineHref(
  entitySlug?: string | null,
  locale: AppLocale = activeLocale(),
): string {
  const base = locale === 'ru' ? '/ru/timeline/' : '/timeline/';
  return entitySlug ? base + entityLinkSearch(entitySlug) : base;
}

export function profilePageHref(
  slug: string,
  locale: AppLocale = activeLocale(),
): string {
  return locale === 'ru' ? `/ru/${slug}/` : `/${slug}/`;
}

export function profilesIndexHref(locale: AppLocale = activeLocale()): string {
  return locale === 'ru' ? '/ru/profiles/' : '/profiles/';
}

export function entryPageHref(
  slug: string,
  locale: AppLocale = activeLocale(),
): string {
  const base = locale === 'ru' ? '/ru/entry/' : '/entry/';
  return slug ? `${base}?s=${encodeURIComponent(slug)}` : base;
}

export function entityPageHref(
  entity: { slug: string; hasProfile?: true },
  locale: AppLocale = activeLocale(),
): string {
  return entity.hasProfile
    ? profilePageHref(entity.slug, locale)
    : entryPageHref(entity.slug, locale);
}

export function switchLanguageLandingHref(): string {
  return landingHref(siblingLocale());
}

// On the Global Timeline, preserve `?e=<slug>` across language switches.
export function switchLanguageTimelineHref(entitySlug: string | null): string {
  return timelineHref(entitySlug, siblingLocale());
}

export function switchLanguageProfilesIndexHref(): string {
  return profilesIndexHref(siblingLocale());
}

// On a Profile Page, switch directly to the sibling locale's Profile Page when
// available, or fall back to that locale's Overview Page for the same entity.
export function switchLanguageProfileHref(
  slug: string,
  hasSiblingProfile: boolean,
): string {
  const targetLocale = siblingLocale();
  return hasSiblingProfile
    ? profilePageHref(slug, targetLocale)
    : entryPageHref(slug, targetLocale);
}

// On an Overview Page (`/entry/?s=<slug>`), switch to the sibling locale's
// Overview Page; if the target locale has a curated Profile for `<slug>`, that
// route auto-redirects to `/<slug>/` or `/ru/<slug>/`.
export function switchLanguageEntryHref(slug: string): string {
  return entryPageHref(slug, siblingLocale());
}

export function isEntryPathname(pathname: string): boolean {
  return /^(\/ru)?\/entry(\/|$)/.test(pathname);
}

export function parseProfileSlugFromPathname(pathname: string): string {
  return pathname.replace(/^\/ru(?=\/|$)/, '').replace(/^\/+|\/+$/g, '') || '';
}

export function parseProfileOrEntryRoute(
  pathname: string,
  search = '',
): ProfileOrEntryRoute {
  if (isEntryPathname(pathname)) {
    return { kind: 'entry', slug: readEntrySlug(search) ?? '' };
  }
  return { kind: 'profile', slug: parseProfileSlugFromPathname(pathname) };
}

export function navigateTo(href: string): void {
  window.location.assign(href);
}

export function replaceLocation(href: string): void {
  window.location.replace(href);
}
