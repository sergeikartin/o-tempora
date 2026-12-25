import { profilePageHref } from '../../shared/config';
import { getLocale } from '../../shared/paraglide/runtime.js';

// The build (vite-plugins/landing-profile-prefetch.ts) writes the Profile Page
// entry's JS/CSS and this locale's eager `marks.core` dataset into the landing
// page as JSON; they're fetched only once the visitor shows intent to open a
// Curiosity's Profile Page, along with that Curiosity's HTML and profile JSON.
const MANIFEST_ID = 'profile-prefetch';

interface PrefetchEntry {
  href: string;
  as?: 'script' | 'style' | 'fetch';
}

let manifestPrefetched = false;
const prefetchedSlugs = new Set<string>();

function appendPrefetch({ href, as }: PrefetchEntry): void {
  const link = document.createElement('link');
  link.rel = 'prefetch';
  link.href = href;
  if (as) link.as = as;
  if (as === 'script' || as === 'fetch') link.crossOrigin = '';
  document.head.append(link);
}

function profileJsonHref(slug: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}profiles/${getLocale()}/${slug}.json`;
}

export function prefetchProfile(slug: string): void {
  if (!manifestPrefetched) {
    const manifest = document.getElementById(MANIFEST_ID)?.textContent;
    if (manifest) {
      manifestPrefetched = true;
      for (const entry of JSON.parse(manifest) as PrefetchEntry[]) {
        appendPrefetch(entry);
      }
    }
  }
  if (prefetchedSlugs.has(slug)) return;
  prefetchedSlugs.add(slug);
  appendPrefetch({ href: profilePageHref(slug) });
  appendPrefetch({ href: profileJsonHref(slug), as: 'fetch' });
}
