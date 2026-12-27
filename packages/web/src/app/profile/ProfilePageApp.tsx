import type { EntityDetails, Profile } from '@o-tempora/shared-types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  type SearchResult,
  useTimelineSearch,
} from '../../features/search-timeline-entities';
import {
  defaultEntityContentStore,
  type EntityContentStore,
} from '../../shared/api';
import {
  entityPageHref,
  isEntryPathname,
  LANDING_HREF,
  navigateTo,
  profilePageHref,
  replaceLocation,
  switchLanguageEntryHref,
  switchLanguageProfileHref,
  TIMELINE_HREF,
} from '../../shared/config';
import {
  findEntity,
  type ProfileAnchor,
  readEntityLinkAnchor,
  readEntrySlug,
} from '../../shared/lib/entity';
import { logError } from '../../shared/lib/log-error';
import { trackEvent } from '../../shared/lib/track-event';
import { m } from '../../shared/paraglide/messages.js';
import { getLocale } from '../../shared/paraglide/runtime.js';
import { ErrorBoundary, SiteFooter } from '../../shared/ui';
import { ProfilePage } from '../../widgets/profile-page';
import { TopBar } from '../../widgets/top-bar';
import {
  type DatasetLoader,
  defaultDatasetLoader,
  useLocaleDatasets,
} from '../datasets';
import styles from './ProfilePageApp.module.css';

export function parseProfileSlugFromPathname(pathname: string): string {
  return pathname.replace(/^\/ru(?=\/|$)/, '').replace(/^\/+|\/+$/g, '') || '';
}

function hasSiblingLocaleProfileInHead(locale: 'en' | 'ru'): boolean {
  if (typeof document === 'undefined') return false;
  const otherLocale = locale === 'ru' ? 'en' : 'ru';
  return (
    document.querySelector(
      `link[rel="alternate"][hreflang="${otherLocale}"]`,
    ) !== null
  );
}

export interface ProfilePageAppProps {
  datasetLoader?: DatasetLoader;
  contentStore?: EntityContentStore;
  // Provided during build-time prerendering when window/document are absent.
  initialSlug?: string;
  hasSiblingLocale?: boolean;
}

export function ProfilePageApp({
  datasetLoader = defaultDatasetLoader,
  contentStore = defaultEntityContentStore,
  initialSlug,
  hasSiblingLocale,
}: ProfilePageAppProps = {}) {
  const locale = getLocale();
  const isEntryRoute = useMemo(
    () =>
      initialSlug !== undefined
        ? false
        : typeof window !== 'undefined' &&
          isEntryPathname(window.location.pathname),
    [initialSlug],
  );
  const slug = useMemo(() => {
    if (initialSlug !== undefined) return initialSlug;
    if (typeof window === 'undefined') return '';
    return isEntryRoute
      ? (readEntrySlug(window.location.search) ?? '')
      : parseProfileSlugFromPathname(window.location.pathname);
  }, [initialSlug, isEntryRoute]);

  // Curated Profiles live in `marks.core`, so defer the ~1.1 MB `marks.extended`
  // chunk to idle prefetch or explicit demand (Search focus / "All peers").
  // Overview Pages (`/entry/`) and any extended-tier slug still request it eagerly.
  const cachedCore = datasetLoader.getCachedCore();
  const isSlugInCore = Boolean(
    slug && cachedCore && findEntity(cachedCore, { slug }),
  );
  const { datasets, extendedStatus, requestExtended } = useLocaleDatasets(
    datasetLoader,
    { eagerExtended: isEntryRoute || !isSlugInCore },
  );

  const subject = useMemo(
    () => (slug ? findEntity(datasets, { slug }) : null),
    [datasets, slug],
  );

  // Redirect `/entry/?s=<slug>` to `/<slug>/` (or `/ru/<slug>/`) when a
  // curated Profile exists in the active locale.
  const shouldRedirectToProfile = Boolean(
    isEntryRoute && subject?.entity.hasProfile,
  );
  useEffect(() => {
    if (!shouldRedirectToProfile || !subject) return;
    replaceLocation(profilePageHref(subject.entity.slug));
  }, [shouldRedirectToProfile, subject]);

  // Update document.title dynamically on Overview Pages (curated Profile Pages
  // already have their entity title baked into the build-time HTML shell).
  useEffect(() => {
    if (!isEntryRoute || !subject || subject.entity.hasProfile) return;
    document.title = `${subject.entity.name} — O Tempora`;
  }, [isEntryRoute, subject]);

  // Curated Profile fetch (only on `/<slug>/` routes).
  const cachedProfile =
    !isEntryRoute && slug
      ? contentStore.getCachedProfile(locale, slug)
      : undefined;
  const profileKey = !isEntryRoute && slug ? `${locale}/${slug}` : null;
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [profileResult, setProfileResult] = useState<
    | { key: string; attempt: number; status: 'ready'; profile: Profile }
    | { key: string; attempt: number; status: 'failed' }
    | null
  >(null);

  const retryProfile = useCallback(() => {
    setProfileAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (isEntryRoute || !slug || !profileKey || cachedProfile !== undefined) {
      return;
    }
    let cancelled = false;
    contentStore
      .loadProfile(locale, slug)
      .then((data) => {
        if (cancelled) return;
        setProfileResult({
          key: profileKey,
          attempt: profileAttempt,
          status: 'ready',
          profile: data,
        });
      })
      .catch((error: unknown) => {
        logError(error, { slug, locale });
        if (!cancelled) {
          setProfileResult({
            key: profileKey,
            attempt: profileAttempt,
            status: 'failed',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    cachedProfile,
    contentStore,
    isEntryRoute,
    locale,
    profileAttempt,
    profileKey,
    slug,
  ]);

  const profile =
    cachedProfile ??
    (profileResult?.key === profileKey &&
    profileResult.attempt === profileAttempt &&
    profileResult.status === 'ready'
      ? profileResult.profile
      : null);

  const profileFailed =
    !isEntryRoute &&
    profile === null &&
    profileResult?.key === profileKey &&
    profileResult.attempt === profileAttempt &&
    profileResult.status === 'failed';

  // Overview Detail-bucket fetch (only on `/entry/?s=<slug>` for unprofiled entities).
  const shouldLoadDetails = Boolean(
    isEntryRoute && subject && !subject.entity.hasProfile,
  );
  const cachedDetails =
    shouldLoadDetails && slug
      ? contentStore.getCachedDetails(locale, slug)
      : undefined;
  const detailsKey = shouldLoadDetails && slug ? `${locale}/${slug}` : null;
  const [detailsAttempt, setDetailsAttempt] = useState(0);
  const [detailsResult, setDetailsResult] = useState<
    | {
        key: string;
        attempt: number;
        status: 'ready';
        details: EntityDetails | null;
      }
    | { key: string; attempt: number; status: 'failed' }
    | null
  >(null);

  const retryDetails = useCallback(() => {
    setDetailsAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (
      !shouldLoadDetails ||
      !slug ||
      !detailsKey ||
      cachedDetails !== undefined
    ) {
      return;
    }
    let cancelled = false;
    contentStore
      .loadDetails(locale, slug)
      .then((data) => {
        if (cancelled) return;
        setDetailsResult({
          key: detailsKey,
          attempt: detailsAttempt,
          status: 'ready',
          details: data,
        });
      })
      .catch((error: unknown) => {
        logError(error, { slug, locale });
        if (!cancelled) {
          setDetailsResult({
            key: detailsKey,
            attempt: detailsAttempt,
            status: 'failed',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    cachedDetails,
    contentStore,
    detailsAttempt,
    detailsKey,
    locale,
    shouldLoadDetails,
    slug,
  ]);

  const overviewDetails =
    cachedDetails !== undefined
      ? cachedDetails
      : detailsResult?.key === detailsKey &&
          detailsResult.attempt === detailsAttempt &&
          detailsResult.status === 'ready'
        ? detailsResult.details
        : null;

  const overviewStatus: 'loading' | 'ready' | 'failed' =
    cachedDetails !== undefined
      ? 'ready'
      : detailsResult?.key === detailsKey &&
          detailsResult.attempt === detailsAttempt
        ? detailsResult.status
        : 'loading';

  // Defer reading window.location.hash until after mount so prerendered
  // Profile HTML hydrates identically on #moment-<n> / #fact-<n> arrivals.
  const [anchor, setAnchor] = useState<ProfileAnchor | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');

  // Honor initial hash and hash changes for #moment-<n> / #fact-<n> Profile Anchors.
  useEffect(() => {
    if (isEntryRoute) return;
    const syncAnchor = () => {
      setAnchor(readEntityLinkAnchor(window.location.hash) ?? undefined);
    };
    syncAnchor();
    window.addEventListener('hashchange', syncAnchor);
    return () => window.removeEventListener('hashchange', syncAnchor);
  }, [isEntryRoute]);

  const hasSearchQuery = searchQuery.trim().length > 0;
  useEffect(() => {
    if (hasSearchQuery) requestExtended();
  }, [hasSearchQuery, requestExtended]);

  const searchStatus = !hasSearchQuery
    ? undefined
    : extendedStatus === 'ready'
      ? 'ready'
      : extendedStatus === 'failed'
        ? 'unavailable'
        : 'loading';

  const searchResults = useTimelineSearch({
    query: searchQuery,
    index: extendedStatus === 'ready' ? datasets : null,
  });

  function handleSelectSearchResult(result: SearchResult) {
    setSearchQuery('');
    trackEvent('search_jump', { entityType: result.entityType });
    navigateTo(entityPageHref(result));
  }

  const languageSwitchHref = useMemo(() => {
    if (isEntryRoute) {
      return switchLanguageEntryHref(slug);
    }
    const hasSibling =
      hasSiblingLocale ?? hasSiblingLocaleProfileInHead(locale);
    return switchLanguageProfileHref(slug, hasSibling);
  }, [hasSiblingLocale, isEntryRoute, locale, slug]);

  return (
    <div className={styles.shell}>
      <TopBar
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        searchResults={searchResults}
        searchStatus={searchStatus}
        onSelectSearchResult={handleSelectSearchResult}
        onSearchFocus={requestExtended}
        switchLanguageHref={languageSwitchHref}
      />

      <div className={styles.content}>
        <ErrorBoundary fallback={m.timelineErrorFallback()}>
          {isEntryRoute ? (
            shouldRedirectToProfile ? (
              <main className={styles.statusBox} aria-busy="true">
                <p className={styles.statusText}>{m.profileLoading()}</p>
              </main>
            ) : !slug ? (
              <main className={styles.statusBox}>
                <p className={styles.statusText}>{m.entryMissingSlug()}</p>
                <div className={styles.statusLinks}>
                  <a className={styles.statusLink} href={LANDING_HREF}>
                    {m.backToHome()}
                  </a>
                  <a className={styles.statusLink} href={TIMELINE_HREF}>
                    {m.profileBackToTimeline()}
                  </a>
                </div>
              </main>
            ) : subject ? (
              <ProfilePage
                key={subject.entity.slug}
                subject={subject}
                overview={{
                  details: overviewDetails,
                  status: overviewStatus,
                  onRetry: retryDetails,
                }}
                dataset={datasets}
              />
            ) : extendedStatus === 'ready' ? (
              <main className={styles.statusBox}>
                <p className={styles.statusText}>{m.entryNotFound()}</p>
                <div className={styles.statusLinks}>
                  <a className={styles.statusLink} href={LANDING_HREF}>
                    {m.backToHome()}
                  </a>
                  <a className={styles.statusLink} href={TIMELINE_HREF}>
                    {m.profileBackToTimeline()}
                  </a>
                </div>
              </main>
            ) : (
              <main className={styles.statusBox} aria-busy="true">
                <p className={styles.statusText}>{m.profileLoading()}</p>
              </main>
            )
          ) : subject && profile ? (
            <ProfilePage
              key={subject.entity.slug}
              subject={subject}
              profile={profile}
              dataset={datasets}
              anchor={anchor}
              onRequestAllPeers={requestExtended}
            />
          ) : !slug || (extendedStatus === 'ready' && !subject) ? (
            <main className={styles.statusBox}>
              <p className={styles.statusText}>{m.profileNotFound()}</p>
              <div className={styles.statusLinks}>
                <a className={styles.statusLink} href={LANDING_HREF}>
                  {m.backToHome()}
                </a>
                <a className={styles.statusLink} href={TIMELINE_HREF}>
                  {m.profileBackToTimeline()}
                </a>
              </div>
            </main>
          ) : profileFailed ? (
            <main className={styles.statusBox}>
              <p className={styles.statusText}>{m.detailsLoadFailed()}</p>
              <button
                type="button"
                className={styles.retryButton}
                onClick={retryProfile}
              >
                {m.detailsRetry()}
              </button>
              <a className={styles.statusLink} href={TIMELINE_HREF}>
                {m.profileBackToTimeline()}
              </a>
            </main>
          ) : (
            <main className={styles.statusBox} aria-busy="true">
              <p className={styles.statusText}>{m.profileLoading()}</p>
            </main>
          )}
        </ErrorBoundary>
      </div>

      <SiteFooter />
    </div>
  );
}
