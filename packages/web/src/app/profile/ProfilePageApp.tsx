import type { Profile } from '@o-tempora/shared-types';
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
  navigateTo,
  profilePageHref,
  switchLanguageProfileHref,
  TIMELINE_HREF,
} from '../../shared/config';
import {
  entityLinkSearch,
  findEntity,
  type ProfileAnchor,
  readEntityLinkAnchor,
} from '../../shared/lib/entity';
import { logError } from '../../shared/lib/log-error';
import { trackEvent } from '../../shared/lib/track-event';
import { m } from '../../shared/paraglide/messages.js';
import { getLocale } from '../../shared/paraglide/runtime.js';
import { ErrorBoundary } from '../../shared/ui';
import {
  buildProfileEnvironment,
  ProfilePage,
} from '../../widgets/profile-page';
import { TopBar } from '../../widgets/top-bar';
import { AppChrome } from '../AppChrome';
import {
  type DatasetLoader,
  defaultDatasetLoader,
  useLocaleDatasets,
} from '../datasets';
import styles from './ProfilePageApp.module.css';

function parseSlugFromLocation(): string {
  return (
    window.location.pathname
      .replace(/^\/ru(?=\/|$)/, '')
      .replace(/^\/+|\/+$/g, '') || ''
  );
}

function hasSiblingLocaleProfileInHead(locale: 'en' | 'ru'): boolean {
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
}

export function ProfilePageApp({
  datasetLoader = defaultDatasetLoader,
  contentStore = defaultEntityContentStore,
}: ProfilePageAppProps = {}) {
  // Load extended dataset right away so contemporaries, events, and Search
  // cover all Detail Levels.
  const { datasets, extendedStatus } = useLocaleDatasets(datasetLoader, {
    eagerExtended: true,
  });
  const locale = getLocale();
  const slug = useMemo(() => parseSlugFromLocation(), []);

  const cachedProfile = slug
    ? contentStore.getCachedProfile(locale, slug)
    : undefined;
  const profileKey = slug ? `${locale}/${slug}` : null;
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [profileResult, setProfileResult] = useState<
    | { key: string; attempt: number; status: 'ready'; profile: Profile }
    | { key: string; attempt: number; status: 'failed' }
    | null
  >(null);
  const [anchor, setAnchor] = useState<ProfileAnchor | undefined>(
    () => readEntityLinkAnchor(window.location.hash) ?? undefined,
  );
  const [searchQuery, setSearchQuery] = useState('');

  const retryProfile = useCallback(() => {
    setProfileAttempt((n) => n + 1);
  }, []);

  // Fetch the subject's static Profile JSON through the shared store.
  useEffect(() => {
    if (!slug || !profileKey || cachedProfile !== undefined) return;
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
  }, [cachedProfile, contentStore, locale, profileAttempt, profileKey, slug]);

  const profile =
    cachedProfile ??
    (profileResult?.key === profileKey &&
    profileResult.attempt === profileAttempt &&
    profileResult.status === 'ready'
      ? profileResult.profile
      : null);

  const profileFailed =
    profile === null &&
    profileResult?.key === profileKey &&
    profileResult.attempt === profileAttempt &&
    profileResult.status === 'failed';

  // Honor hash changes for #moment-<n> / #fact-<n> Profile Anchors.
  useEffect(() => {
    const onHashChange = () => {
      setAnchor(readEntityLinkAnchor(window.location.hash) ?? undefined);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const subject = useMemo(
    () => (slug ? findEntity(datasets, { slug }) : null),
    [datasets, slug],
  );

  const env = useMemo(
    () =>
      subject && profile
        ? buildProfileEnvironment(subject, profile, datasets)
        : null,
    [subject, profile, datasets],
  );

  const hasSearchQuery = searchQuery.trim().length > 0;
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
    selectedDomains: [],
    selectedRegions: [],
    selectedConflictsMilestonesValues: [],
  });

  function handleSelectSearchResult(result: SearchResult) {
    setSearchQuery('');
    const target = findEntity(datasets, {
      id: result.id,
      entityType: result.entityType,
    });
    if (!target) return;
    const entity = target.entity;
    trackEvent('search_jump', { entityType: result.entityType });
    if (entity.hasProfile) {
      navigateTo(profilePageHref(entity.slug));
      return;
    }
    navigateTo(`${TIMELINE_HREF}${entityLinkSearch(entity.slug)}`);
  }

  const languageSwitchHref = useMemo(() => {
    const hasSibling = hasSiblingLocaleProfileInHead(locale);
    return switchLanguageProfileHref(slug, hasSibling);
  }, [locale, slug]);

  return (
    <AppChrome>
      {(openHelp) => (
        <div className={styles.shell}>
          <TopBar
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            searchResults={searchResults}
            searchStatus={searchStatus}
            onSelectSearchResult={handleSelectSearchResult}
            onOpenHelp={openHelp}
            switchLanguageHref={languageSwitchHref}
          />

          <ErrorBoundary fallback={m.timelineErrorFallback()}>
            {env && profile ? (
              <ProfilePage env={env} profile={profile} anchor={anchor} />
            ) : !slug || (extendedStatus === 'ready' && !subject) ? (
              <main className={styles.statusBox}>
                <p className={styles.statusText}>{m.profileNotFound()}</p>
                <a className={styles.statusLink} href={TIMELINE_HREF}>
                  {m.profileBackToTimeline()}
                </a>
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
      )}
    </AppChrome>
  );
}
