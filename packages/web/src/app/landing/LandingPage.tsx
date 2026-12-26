import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  SearchBar,
  type SearchResult,
  useTimelineSearch,
} from '../../features/search-timeline-entities';
import {
  entityPageHref,
  navigateTo,
  profilePageHref,
  SIBLING_LANDING_HREF,
  TIMELINE_HREF,
} from '../../shared/config';
import { entityLinkHash } from '../../shared/lib/entity';
import { trackEvent } from '../../shared/lib/track-event';
import { m } from '../../shared/paraglide/messages.js';
import { Logo, SiteFooter } from '../../shared/ui';
import {
  type DatasetLoader,
  defaultDatasetLoader,
  type LocaleDatasets,
  mergeDatasets,
} from '../datasets';
import { CuriosityFigure } from './CuriosityFigure';
import { CURIOSITIES } from './curiosities';
import { FEATURED_PROFILES } from './featured-profiles';
import styles from './LandingPage.module.css';
import { prefetchProfile } from './prefetch-profile';

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d={
          direction === 'left'
            ? 'M12.5 4.5 7 10l5.5 5.5'
            : 'M7.5 4.5 13 10l-5.5 5.5'
        }
      />
    </svg>
  );
}

function ArrowRight() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 10h11m-4.5-4.5L15 10l-4.5 4.5" />
    </svg>
  );
}

function curiosityIdFromHash(): string | null {
  const id = window.location.hash.slice(1);
  return CURIOSITIES.some((curiosity) => curiosity.id === id) ? id : null;
}

export interface LandingPageProps {
  datasetLoader?: DatasetLoader;
}

export function LandingPage({
  datasetLoader = defaultDatasetLoader,
}: LandingPageProps = {}) {
  const [activeId, setActiveId] = useState(CURIOSITIES[0].id);
  const active =
    CURIOSITIES.find((curiosity) => curiosity.id === activeId) ??
    CURIOSITIES[0];

  const activeIndex = CURIOSITIES.findIndex(
    (curiosity) => curiosity.id === active.id,
  );
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [hash, setHash] = useState('');

  // Lazy Search dataset state: stays unloaded during SSR and initial paint,
  // fetching `marks.core` + `marks.extended` on demand once the visitor focuses
  // or types in the Search bar.
  const [searchQuery, setSearchQuery] = useState('');
  const [searchIndex, setSearchIndex] = useState<LocaleDatasets | null>(null);
  const [searchLoadState, setSearchLoadState] = useState<
    'idle' | 'loading' | 'ready' | 'failed'
  >('idle');
  const searchLoadStartedRef = useRef(false);

  const ensureSearchIndex = useCallback(() => {
    if (searchLoadStartedRef.current) return;
    searchLoadStartedRef.current = true;
    setSearchLoadState('loading');
    datasetLoader.requestExtended();
    Promise.all([datasetLoader.loadCore(), datasetLoader.loadExtended()]).then(
      ([core, extended]) => {
        setSearchIndex(mergeDatasets(core, extended));
        setSearchLoadState('ready');
      },
      () => {
        setSearchLoadState('failed');
      },
    );
  }, [datasetLoader]);

  const handleSearchQueryChange = useCallback(
    (nextQuery: string) => {
      setSearchQuery(nextQuery);
      if (nextQuery.trim().length > 0) ensureSearchIndex();
    },
    [ensureSearchIndex],
  );

  const searchResults = useTimelineSearch({
    query: searchQuery,
    index: searchIndex,
  });

  const hasSearchQuery = searchQuery.trim().length > 0;
  const searchStatus = !hasSearchQuery
    ? undefined
    : searchLoadState === 'ready'
      ? 'ready'
      : searchLoadState === 'failed'
        ? 'unavailable'
        : 'loading';

  const handleSelectSearchResult = useCallback((result: SearchResult) => {
    setSearchQuery('');
    trackEvent('search_jump', { entityType: result.entityType });
    navigateTo(entityPageHref(result));
  }, []);

  // The chosen curiosity lives in the hash so a reload or shared link reopens
  // it; it is read after mount because the prerendered HTML has no hash.
  useEffect(() => {
    const id = curiosityIdFromHash();
    if (id) {
      setActiveId(id);
      setHash(`#${id}`);
    }
  }, []);

  const pickIndex = (index: number, method: 'chip' | 'stepper') => {
    const next = CURIOSITIES[index];
    if (!next) return;
    trackEvent('landing_curiosity_select', { curiosity: next.id, method });
    setActiveId(next.id);
    setHash(`#${next.id}`);
    window.history.replaceState(null, '', `#${next.id}`);
  };
  const step = (delta: number) =>
    pickIndex(
      (activeIndex + delta + CURIOSITIES.length) % CURIOSITIES.length,
      'stepper',
    );

  const onChipKeyDown = (event: KeyboardEvent) => {
    const last = CURIOSITIES.length - 1;
    const target = {
      ArrowRight: activeIndex === last ? 0 : activeIndex + 1,
      ArrowDown: activeIndex === last ? 0 : activeIndex + 1,
      ArrowLeft: activeIndex === 0 ? last : activeIndex - 1,
      ArrowUp: activeIndex === 0 ? last : activeIndex - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    pickIndex(target, 'chip');
    chipRefs.current[target]?.focus();
  };

  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <Logo />
        <a className={styles.navLink} href={`${SIBLING_LANDING_HREF}${hash}`}>
          {m.switchLanguageLabel()}
        </a>
      </header>
      <main className={styles.content}>
        <section className={styles.hero}>
          <div className={styles.intro}>
            <h1 className={styles.headline}>{m.landingHeadline()}</h1>
            <p className={styles.pitch}>{m.landingPitch()}</p>
          </div>
          <div className={styles.picker}>
            <p className={styles.legend} id="landing-cases-label">
              {m.landingCasesLabel()}
            </p>
            <div
              className={styles.chips}
              role="toolbar"
              aria-labelledby="landing-cases-label"
            >
              {CURIOSITIES.map((curiosity, index) => (
                <button
                  key={curiosity.id}
                  ref={(node) => {
                    chipRefs.current[index] = node;
                  }}
                  type="button"
                  className={styles.chip}
                  data-label={curiosity.chip()}
                  aria-pressed={curiosity.id === active.id}
                  tabIndex={curiosity.id === active.id ? 0 : -1}
                  onClick={() => pickIndex(index, 'chip')}
                  onKeyDown={onChipKeyDown}
                >
                  {curiosity.chip()}
                </button>
              ))}
            </div>
            <fieldset
              className={styles.stepper}
              aria-labelledby="landing-cases-label"
            >
              <button
                type="button"
                className={styles.stepButton}
                aria-label={m.landingPrevCase()}
                onClick={() => step(-1)}
              >
                <Chevron direction="left" />
              </button>
              <p className={styles.stepLabel}>
                <span className={styles.stepName}>{active.chip()}</span>
                <span className={styles.stepCount}>
                  {activeIndex + 1} / {CURIOSITIES.length}
                </span>
              </p>
              <button
                type="button"
                className={styles.stepButton}
                aria-label={m.landingNextCase()}
                onClick={() => step(1)}
              >
                <Chevron direction="right" />
              </button>
            </fieldset>
          </div>
          <div className={styles.story}>
            <p className={styles.lede} aria-live="polite">
              {active.lede()}
            </p>
            <a
              className={styles.cta}
              href={`${profilePageHref(active.lead)}${entityLinkHash(active.anchor)}`}
              onPointerEnter={() => prefetchProfile(active.lead)}
              onFocus={() => prefetchProfile(active.lead)}
              onTouchStart={() => prefetchProfile(active.lead)}
              onClick={() =>
                trackEvent('landing_cta_click', { curiosity: active.id })
              }
            >
              {m.landingCta()}
              <ArrowRight />
            </a>
          </div>
          <CuriosityFigure curiosity={active} />
        </section>

        <section
          className={styles.discovery}
          aria-labelledby="landing-search-heading"
        >
          <div className={styles.searchSection}>
            <h2 className={styles.sectionHeading} id="landing-search-heading">
              {m.landingSearchHeading()}
            </h2>
            <div className={styles.searchWrap}>
              <SearchBar
                query={searchQuery}
                onQueryChange={handleSearchQueryChange}
                results={searchResults}
                status={searchStatus}
                onSelectResult={handleSelectSearchResult}
                onFocus={ensureSearchIndex}
                variant="prominent"
              />
            </div>
          </div>

          <div className={styles.featuredSection}>
            <h2 className={styles.sectionHeading}>
              {m.landingFeaturedHeading()}
            </h2>
            <ul className={styles.featuredGrid}>
              {FEATURED_PROFILES.map((item) => (
                <li key={item.slug} className={styles.featuredItem}>
                  <a
                    className={styles.featuredCard}
                    href={profilePageHref(item.slug)}
                    onPointerEnter={() => prefetchProfile(item.slug)}
                    onFocus={() => prefetchProfile(item.slug)}
                    onTouchStart={() => prefetchProfile(item.slug)}
                  >
                    <span className={styles.featuredMeta}>
                      <span
                        className={styles.featuredDot}
                        style={{ background: item.color }}
                        aria-hidden="true"
                      />
                      <span className={styles.featuredDates}>
                        {item.dates()}
                      </span>
                    </span>
                    <span className={styles.featuredName}>{item.name()}</span>
                    <span className={styles.featuredHook}>{item.hook()}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <aside
            className={styles.timelineCallout}
            aria-labelledby="landing-timeline-callout-heading"
          >
            <div className={styles.timelineCalloutCopy}>
              <h2
                className={styles.timelineCalloutHeading}
                id="landing-timeline-callout-heading"
              >
                {m.landingTimelineCalloutHeading()}
              </h2>
              <p className={styles.timelineCalloutBody}>
                {m.landingTimelineCalloutBody()}
              </p>
            </div>
            <a className={styles.timelineCalloutBtn} href={TIMELINE_HREF}>
              {m.landingTimelineCalloutCta()}
              <ArrowRight />
            </a>
          </aside>
        </section>
      </main>
      <SiteFooter className={styles.footer} />
    </div>
  );
}
