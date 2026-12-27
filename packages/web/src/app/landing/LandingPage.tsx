import { useCallback, useMemo, useRef, useState } from 'react';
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
import { formatYear, formatYearRange } from '../../shared/lib/date';
import { entityLinkHash } from '../../shared/lib/entity';
import { trackEvent } from '../../shared/lib/track-event';
import { m } from '../../shared/paraglide/messages.js';
import { LanguageSwitch, Logo, SiteFooter } from '../../shared/ui';
import {
  type DatasetLoader,
  defaultDatasetLoader,
  type LocaleDatasets,
  mergeDatasets,
} from '../datasets';
import {
  COMPANION_CURIOSITIES,
  CURIOSITIES,
  type Curiosity,
  type CuriosityMark,
  formatCuriositySpan,
  LEAD_CURIOSITY,
} from './curiosities';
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

// Single-lane mark matching O Tempora's own timeline grammar:
// a rounded horizontal bar for lives and conflicts, or a dot for single-year milestones.
function MarkGlyph({ mark }: { mark: CuriosityMark }) {
  const isPoint = mark.end === undefined;
  return (
    <svg
      className={styles.markGlyph}
      width="16"
      height="12"
      viewBox="0 0 16 12"
      aria-hidden="true"
    >
      {isPoint ? (
        <circle
          className={styles.markDot}
          cx="8"
          cy="6"
          r="3.5"
          fill={mark.color}
        />
      ) : (
        <line
          className={styles.markLine}
          x1="2"
          x2="14"
          y1="6"
          y2="6"
          stroke={mark.color}
          strokeWidth="4"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

// Proportional two-life overlap diagram for the lead featured profile, drawn to
// real year scale so cold visitors grasp O Tempora's parallel-lives visual grammar at a glance.
function LeadOverlapTimeline({ curiosity }: { curiosity: Curiosity }) {
  const first = curiosity.marks[0];
  const second = curiosity.marks[1];
  if (!first || !second || !first.end || !second.end) return null;

  const minYear = 1445;
  const maxYear = 1572;
  const span = maxYear - minYear;
  const pct = (year: number) => `${((year - minYear) / span) * 100}%`;
  const widthPct = (start: number, end: number) =>
    `${((end - start) / span) * 100}%`;

  const tracks = [
    {
      mark: first,
      label: curiosity.companionName?.() ?? first.slug,
      years: formatYearRange(first.start.year, first.end.year),
      isLead: first.slug === curiosity.lead,
    },
    {
      mark: second,
      label: curiosity.name(),
      years: formatYearRange(second.start.year, second.end.year),
      isLead: second.slug === curiosity.lead,
    },
  ];
  const momentYear = curiosity.momentYear;

  return (
    <div className={styles.leadChart} aria-hidden="true">
      {momentYear !== undefined && (
        <div
          className={styles.leadChartMomentLine}
          style={{ left: pct(momentYear) }}
        />
      )}

      <div className={styles.leadChartTracks}>
        {tracks.map(({ mark, label, years, isLead }) => {
          const left = pct(mark.start.year);
          const width = widthPct(
            mark.start.year,
            mark.end?.year ?? mark.start.year,
          );
          return (
            <div key={mark.slug} className={styles.leadChartTrack}>
              <div
                className={styles.leadChartLabelRow}
                style={{ paddingLeft: left }}
              >
                <span className={styles.leadChartLabelGroup}>
                  <span
                    className={
                      isLead
                        ? styles.leadChartLabelStrong
                        : styles.leadChartLabel
                    }
                  >
                    {label}
                  </span>
                  <span className={styles.leadChartYears}>{years}</span>
                </span>
              </div>
              <div className={styles.leadChartBarSlot}>
                <span
                  className={styles.leadChartBar}
                  style={{
                    left,
                    width,
                    backgroundColor: mark.color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className={styles.leadChartAxis}>
        <span className={styles.leadChartTick} style={{ left: pct(1450) }}>
          {formatYear(1450)}
        </span>
        {momentYear !== undefined && (
          <span
            className={styles.leadChartTickAccent}
            style={{ left: pct(momentYear) }}
          >
            {formatYear(momentYear)}
          </span>
        )}
        <span className={styles.leadChartTick} style={{ left: pct(1550) }}>
          {formatYear(1550)}
        </span>
      </div>
    </div>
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

  // Active featured profile hovered or focused — cross-highlights its exact
  // mark(s) on the 2,800-year panoramic axis band below.
  const [activeCuriosityId, setActiveCuriosityId] = useState<string | null>(
    null,
  );

  const highlightedSlugs = useMemo(() => {
    if (!activeCuriosityId) return undefined;
    const item = CURIOSITIES.find((entry) => entry.id === activeCuriosityId);
    if (!item) return undefined;
    return new Set(item.marks.map((mark) => mark.slug));
  }, [activeCuriosityId]);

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
        searchLoadStartedRef.current = false;
        setSearchLoadState('failed');
      },
    );
  }, [datasetLoader]);

  const handleSearchQueryChange = useCallback(
    (nextQuery: string) => {
      setSearchQuery(nextQuery);
      if (nextQuery.trim().length > 0) {
        ensureSearchIndex();
      } else if (searchLoadState === 'failed') {
        setSearchLoadState('idle');
      }
    },
    [ensureSearchIndex, searchLoadState],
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

  const activateCuriosity = useCallback((item: Curiosity) => {
    prefetchProfile(item.lead);
    setActiveCuriosityId(item.id);
  }, []);

  const deactivateCuriosity = useCallback((id: string) => {
    setActiveCuriosityId((current) => (current === id ? null : current));
  }, []);

  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <div className={styles.topBarLogo}>
            <Logo />
          </div>
          <LanguageSwitch href={SIBLING_LANDING_HREF} />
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

            <div className={styles.folio}>
              <a
                className={styles.leadCard}
                href={`${profilePageHref(LEAD_CURIOSITY.lead)}${entityLinkHash(LEAD_CURIOSITY.anchor)}`}
                onPointerEnter={() => activateCuriosity(LEAD_CURIOSITY)}
                onPointerLeave={() => deactivateCuriosity(LEAD_CURIOSITY.id)}
                onFocus={() => activateCuriosity(LEAD_CURIOSITY)}
                onBlur={() => deactivateCuriosity(LEAD_CURIOSITY.id)}
                onTouchStart={() => prefetchProfile(LEAD_CURIOSITY.lead)}
                onClick={() =>
                  trackEvent('landing_cta_click', {
                    curiosity: LEAD_CURIOSITY.id,
                  })
                }
              >
                <div className={styles.leadHeader}>
                  <span className={styles.leadName}>
                    {LEAD_CURIOSITY.name()}
                  </span>
                  <span className={styles.leadSpan}>
                    {formatCuriositySpan(LEAD_CURIOSITY)}
                  </span>
                </div>

                <LeadOverlapTimeline curiosity={LEAD_CURIOSITY} />

                <p className={styles.leadText}>{LEAD_CURIOSITY.lede()}</p>

                <span className={styles.leadAction}>
                  {m.landingProfileCta()}
                  <ArrowRight size={15} />
                </span>
              </a>

              <ol className={styles.companionList}>
                {COMPANION_CURIOSITIES.map((item) => {
                  const leadMark =
                    item.marks.find((mark) => mark.slug === item.lead) ??
                    item.marks[0];
                  return (
                    <li key={item.id} className={styles.companionItem}>
                      <a
                        className={styles.companionRow}
                        href={`${profilePageHref(item.lead)}${entityLinkHash(item.anchor)}`}
                        onPointerEnter={() => activateCuriosity(item)}
                        onPointerLeave={() => deactivateCuriosity(item.id)}
                        onFocus={() => activateCuriosity(item)}
                        onBlur={() => deactivateCuriosity(item.id)}
                        onTouchStart={() => prefetchProfile(item.lead)}
                        onClick={() =>
                          trackEvent('landing_cta_click', {
                            curiosity: item.id,
                          })
                        }
                      >
                        <span className={styles.companionBody}>
                          <span className={styles.companionTop}>
                            <MarkGlyph mark={leadMark} />
                            <span className={styles.companionTitleGroup}>
                              <span className={styles.companionName}>
                                {item.name()}
                              </span>
                              <span className={styles.companionSpan}>
                                {formatCuriositySpan(item)}
                              </span>
                            </span>
                          </span>
                          <span className={styles.companionText}>
                            {item.lede()}
                          </span>
                        </span>
                        <span
                          className={styles.companionArrow}
                          aria-hidden="true"
                        >
                          <ArrowRight size={15} />
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>
        </section>

        <div className={styles.bandWrap}>
          <PanoramicAxisBand highlightedSlugs={highlightedSlugs} />
        </div>
      </main>

      <div className={styles.footerWrap}>
        <SiteFooter className={styles.footer} />
      </div>
    </div>
  );
}
