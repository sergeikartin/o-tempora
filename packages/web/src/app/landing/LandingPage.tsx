import { useCallback, useRef, useState } from 'react';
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
} from '../../shared/config';
import { entityLinkHash } from '../../shared/lib/entity';
import { trackEvent } from '../../shared/lib/track-event';
import { m } from '../../shared/paraglide/messages.js';
import { getLocale } from '../../shared/paraglide/runtime.js';
import { Logo, SiteFooter } from '../../shared/ui';
import {
  type DatasetLoader,
  defaultDatasetLoader,
  type LocaleDatasets,
  mergeDatasets,
} from '../datasets';
import { CURIOSITIES, type CuriosityMark } from './curiosities';
import styles from './LandingPage.module.css';
import { PanoramicAxisBand } from './PanoramicAxisBand';
import { prefetchProfile } from './prefetch-profile';

function ArrowRight({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 10h11m-4.5-4.5L15 10l-4.5 4.5" />
    </svg>
  );
}

// Compact two-mark overlap glyph drawn in O Tempora's own lane palette:
// two offset bars for overlapping lives, or a bar paired with a milestone dot.
function OverlapGlyph({ marks }: { marks: readonly CuriosityMark[] }) {
  const first = marks[0];
  const second = marks[1];
  if (!first) return null;
  const secondIsPoint = second?.end === undefined;
  return (
    <svg
      className={styles.hookGlyph}
      width="34"
      height="12"
      viewBox="0 0 34 12"
      aria-hidden="true"
    >
      <line
        className={styles.markLine}
        x1="2"
        x2="24"
        y1="3.5"
        y2="3.5"
        stroke={first.color}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      {second &&
        (secondIsPoint ? (
          <circle
            className={styles.markDot}
            cx="15"
            cy="9"
            r="2.6"
            fill={second.color}
          />
        ) : (
          <line
            className={styles.markLine}
            x1="10"
            x2="32"
            y1="9"
            y2="9"
            stroke={second.color}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        ))}
    </svg>
  );
}

export interface LandingPageProps {
  datasetLoader?: DatasetLoader;
}

export function LandingPage({
  datasetLoader = defaultDatasetLoader,
}: LandingPageProps = {}) {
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

  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <div className={styles.topBarLogo}>
            <Logo />
          </div>
          <a
            className={styles.topBarLang}
            href={SIBLING_LANDING_HREF}
            lang={getLocale() === 'ru' ? 'en' : 'ru'}
            data-switch-language
          >
            {m.switchLanguageLabel()}
          </a>
        </div>
      </header>

      <main className={styles.content}>
        <section className={styles.hero}>
          <div className={styles.intro}>
            <h1 className={styles.headline}>{m.landingHeadline()}</h1>
            <p className={styles.pitch}>{m.landingPitch()}</p>

            <div className={styles.heroSearch}>
              <SearchBar
                variant="prominent"
                query={searchQuery}
                onQueryChange={handleSearchQueryChange}
                results={searchResults}
                status={searchStatus}
                onSelectResult={handleSelectSearchResult}
                onFocus={ensureSearchIndex}
              />
              <p className={styles.searchHint}>{m.landingSearchHint()}</p>
            </div>
          </div>

          <section
            className={styles.hooksSection}
            aria-labelledby="landing-overlaps-heading"
          >
            <div className={styles.hooksHeader}>
              <h2 className={styles.hooksHeading} id="landing-overlaps-heading">
                {m.landingOverlapsHeading()}
              </h2>
              <p className={styles.hooksNote}>{m.landingOverlapsNote()}</p>
            </div>
            <ol className={styles.hooksList}>
              {CURIOSITIES.map((item) => (
                <li key={item.id} className={styles.hookItem}>
                  <a
                    className={styles.hookRow}
                    href={`${profilePageHref(item.lead)}${entityLinkHash(item.anchor)}`}
                    onPointerEnter={() => prefetchProfile(item.lead)}
                    onFocus={() => prefetchProfile(item.lead)}
                    onTouchStart={() => prefetchProfile(item.lead)}
                    onClick={() =>
                      trackEvent('landing_cta_click', { curiosity: item.id })
                    }
                  >
                    <span className={styles.hookMeta}>
                      <span className={styles.hookYear}>{item.year}</span>
                      <OverlapGlyph marks={item.marks} />
                    </span>
                    <span className={styles.hookName}>{item.name()}</span>
                    <span className={styles.hookText}>{item.lede()}</span>
                    <span className={styles.hookArrow} aria-hidden="true">
                      <ArrowRight size={15} />
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </section>
        </section>

        <div className={styles.bandWrap}>
          <PanoramicAxisBand />
        </div>
      </main>

      <div className={styles.footerWrap}>
        <SiteFooter className={styles.footer} />
      </div>
    </div>
  );
}
