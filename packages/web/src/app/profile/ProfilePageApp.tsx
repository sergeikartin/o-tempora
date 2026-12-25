import type { MarkDataset, Profile } from '@o-tempora/shared-types';
import {
  lazy,
  Suspense,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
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
import {
  extendedDatasetPromise,
  type LocaleDatasets,
  localeDatasetsPromise,
  requestExtendedLoad,
} from '../locale-datasets';
import styles from './ProfilePageApp.module.css';

const AboutPanel = lazy(() =>
  import('../../widgets/about-panel').then((mod) => ({
    default: mod.AboutPanel,
  })),
);
const HelpPanel = lazy(() =>
  import('../../widgets/help-panel').then((mod) => ({
    default: mod.HelpPanel,
  })),
);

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

function mergeDatasets(
  core: LocaleDatasets,
  extended: LocaleDatasets | null,
): MarkDataset {
  if (!extended) return core;
  return {
    people: [...core.people, ...extended.people],
    conflicts: [...core.conflicts, ...extended.conflicts],
    milestones: [...core.milestones, ...extended.milestones],
  };
}

export interface ProfilePageAppProps {
  contentStore?: EntityContentStore;
}

export function ProfilePageApp({
  contentStore = defaultEntityContentStore,
}: ProfilePageAppProps = {}) {
  const coreDatasets = use(localeDatasetsPromise);
  const locale = getLocale();
  const slug = useMemo(() => parseSlugFromLocation(), []);

  const [extendedDatasets, setExtendedDatasets] =
    useState<LocaleDatasets | null>(null);
  const [extendedStatus, setExtendedStatus] = useState<
    'loading' | 'ready' | 'failed'
  >('loading');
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
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);

  const retryProfile = useCallback(() => {
    setProfileAttempt((n) => n + 1);
  }, []);

  // Load extended dataset right away so contemporaries, events, and Search cover all Detail Levels.
  useEffect(() => {
    let cancelled = false;
    requestExtendedLoad();
    extendedDatasetPromise.then(
      (ext) => {
        if (cancelled) return;
        setExtendedDatasets(ext);
        setExtendedStatus('ready');
      },
      () => {
        if (!cancelled) setExtendedStatus('failed');
      },
    );
    return () => {
      cancelled = true;
    };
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

  // '?' opens Help modal just like on the Timeline.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey)
        return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      )
        return;
      if (document.querySelector('[aria-modal="true"]')) return;
      setIsHelpOpen(true);
      trackEvent('help_open', { via: 'key' });
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const datasets = useMemo(
    () => mergeDatasets(coreDatasets, extendedDatasets),
    [coreDatasets, extendedDatasets],
  );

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
    <div className={styles.shell}>
      <TopBar
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        searchResults={searchResults}
        searchStatus={searchStatus}
        onSelectSearchResult={handleSelectSearchResult}
        onOpenHelp={() => {
          setIsHelpOpen(true);
          trackEvent('help_open', { via: 'button' });
        }}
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

      <Suspense fallback={null}>
        {isHelpOpen && (
          <HelpPanel
            isOpen={isHelpOpen}
            onClose={() => setIsHelpOpen(false)}
            onOpenAbout={() => {
              setIsHelpOpen(false);
              setIsAboutOpen(true);
              trackEvent('about_open');
            }}
          />
        )}
        {isAboutOpen && (
          <AboutPanel
            isOpen={isAboutOpen}
            onClose={() => setIsAboutOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
}
