import type { Profile } from '@o-tempora/shared-types';
import { useEffect, useState } from 'react';
import { getLocale } from '../../../shared/paraglide/runtime.js';
import type { ProfileState } from '../lib/profile';

// One request per Profile per page load; a failed one is dropped so reopening
// the entity retries. Resolved Profiles stay cached synchronously so a Profile
// pre-fetched during Selection resolution opens without a loading flash.
const requests = new Map<string, Promise<Profile>>();
const resolvedProfiles = new Map<string, Profile>();

function profileUrl(locale: string, slug: string): string {
  return `${import.meta.env.BASE_URL}profiles/${locale}/${slug}.json`;
}

export function loadProfile(
  slug: string,
  locale: string = getLocale(),
): Promise<Profile> {
  const url = profileUrl(locale, slug);
  let request = requests.get(url);
  if (!request) {
    request = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`${url}: ${response.status}`);
        return response.json() as Promise<Profile>;
      })
      .then((profile) => {
        resolvedProfiles.set(url, profile);
        return profile;
      });
    request.catch(() => requests.delete(url));
    requests.set(url, request);
  }
  return request;
}

export function useProfile(slug: string | null): ProfileState | undefined {
  const locale = getLocale();
  const key = slug && `${locale}/${slug}`;
  const cached = slug
    ? resolvedProfiles.get(profileUrl(locale, slug))
    : undefined;
  const [settled, setSettled] = useState<{
    key: string;
    state: ProfileState;
  } | null>(null);

  useEffect(() => {
    if (!slug || !key) return;
    if (resolvedProfiles.has(profileUrl(locale, slug))) return;
    let isCurrent = true;
    loadProfile(slug, locale).then(
      (profile) => {
        if (isCurrent) setSettled({ key, state: { status: 'ready', profile } });
      },
      () => {
        if (isCurrent) setSettled({ key, state: { status: 'failed' } });
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [key, locale, slug]);

  if (!key) return undefined;
  if (cached) return { status: 'ready', profile: cached };
  return settled?.key === key ? settled.state : { status: 'loading' };
}
