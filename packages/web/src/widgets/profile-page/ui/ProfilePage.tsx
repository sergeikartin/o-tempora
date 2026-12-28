import type {
  EntityDetails,
  MarkDataset,
  Profile,
} from '@o-tempora/shared-types';
import {
  type CSSProperties,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  DOMAIN_LABELS,
  entityPageHref,
  type ProfileAnchor,
  REGION_LABELS,
  timelineHref,
} from '../../../shared/config';
import type { TimelineEntity } from '../../../shared/lib/entity';
import { scrollIntoViewRespectingMotion } from '../../../shared/lib/motion';
import { trackEvent } from '../../../shared/lib/track-event';
import { m } from '../../../shared/paraglide/messages.js';
import { RichText } from '../../../shared/ui';
import {
  buildProfileEnvironment,
  type ConnectedEntityItem,
  type ContemporaryPerson,
  groupByField,
  groupByGeneration,
  type LifetimeEvent,
  selectCuratedEvents,
  stripTrailingYears,
} from '../model/environment';
import styles from './ProfilePage.module.css';
import {
  type HoveredTimelineConnection,
  ProfileTimeline,
} from './ProfileTimeline';

const EMPTY_PROFILE: Profile = {
  overview: '',
  keyMoments: [],
  interestingFacts: [],
  connections: [],
  wikipediaUrl: '',
};

export interface OverviewContent {
  details: EntityDetails | null;
  status: 'loading' | 'ready' | 'failed';
  onRetry: () => void;
}

export interface ProfilePageProps {
  subject: TimelineEntity;
  profile?: Profile;
  overview?: OverviewContent;
  dataset: MarkDataset;
  anchor?: ProfileAnchor;
}

function portraitSrc(url: string): string {
  return url.includes('?') ? `${url}&width=500` : `${url}?width=500`;
}

function connectionFromPeer(
  peer: ContemporaryPerson,
): HoveredTimelineConnection {
  return {
    id: peer.person.id,
    name: peer.person.name,
    color: peer.color,
    startYear: peer.birthYear,
    endYear: peer.deathYear,
    ...(peer.person.lifespan.start.approximate && {
      startApproximate: true as const,
    }),
    ...(peer.person.lifespan.end?.approximate && {
      endApproximate: true as const,
    }),
    spanLabel: peer.spanLabel,
    relationToLife: 'during',
  };
}

function connectionFromNonContemporary(
  c: ConnectedEntityItem,
): HoveredTimelineConnection {
  return {
    id: c.slug,
    name: c.name,
    color: c.color,
    startYear: c.startYear,
    endYear: c.endYear,
    spanLabel: c.spanLabel,
    relationToLife: c.relationToLife,
  };
}

export function ProfilePage({
  subject,
  profile,
  overview,
  dataset,
  anchor,
}: ProfilePageProps) {
  const effectiveProfile = profile ?? EMPTY_PROFILE;
  const env = useMemo(
    () => buildProfileEnvironment(subject, effectiveProfile, dataset),
    [subject, effectiveProfile, dataset],
  );
  const tooltipIdPrefix = useId();
  const [hoveredConnection, setHoveredConnection] =
    useState<HoveredTimelineConnection | null>(null);
  const [tooltipDismissed, setTooltipDismissed] = useState(false);

  useEffect(() => {
    if (!hoveredConnection || tooltipDismissed) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTooltipDismissed(true);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [hoveredConnection, tooltipDismissed]);
  // Split direct timeline hover from card/row cross-highlight & pinned/anchored
  // selection: direct hover highlights the matching card below without adding a
  // halo on the timeline mark, while hovering a card below or pinning/anchoring
  // surfaces the selection halo on the timeline.
  const [pinnedMomentIndex, setPinnedMomentIndex] = useState<number | null>(
    anchor?.kind === 'moment' ? anchor.index - 1 : null,
  );
  const [hoveredCardMomentIndex, setHoveredCardMomentIndex] = useState<
    number | null
  >(null);
  const [hoveredTimelineMomentIndex, setHoveredTimelineMomentIndex] = useState<
    number | null
  >(null);
  const activeMomentForCards =
    hoveredTimelineMomentIndex ?? hoveredCardMomentIndex ?? pinnedMomentIndex;
  const highlightedMomentForTimeline =
    hoveredCardMomentIndex ?? pinnedMomentIndex;

  const [hoveredListEventId, setHoveredListEventId] = useState<string | null>(
    null,
  );
  const [hoveredTimelineEventId, setHoveredTimelineEventId] = useState<
    string | null
  >(null);
  const [pinnedEventId, setPinnedEventId] = useState<string | null>(null);
  const activeEventForList =
    hoveredTimelineEventId ?? hoveredListEventId ?? pinnedEventId;
  const highlightedEventForTimeline = hoveredListEventId ?? pinnedEventId;
  const [failedPortraitUrl, setFailedPortraitUrl] = useState<string | null>(
    null,
  );
  const [timelineHeightPx, setTimelineHeightPx] = useState<number | null>(null);
  const portraitImgRef = useRef<HTMLImageElement>(null);

  const momentRefs = useRef<Record<number, HTMLElement | null>>({});
  const factRefs = useRef<Record<number, HTMLElement | null>>({});
  const eventRefs = useRef<Record<string, HTMLElement | null>>({});

  const image = profile?.image ?? overview?.details?.image;
  const portraitFailed = Boolean(image && failedPortraitUrl === image);
  const imageAttribution =
    profile?.imageAttribution ?? overview?.details?.imageAttribution;
  const wikipediaUrl = profile?.wikipediaUrl ?? overview?.details?.wikipediaUrl;
  const wikipediaLabel = profile
    ? m.profileWikipedia()
    : m.overviewReadOnWikipedia();

  // Catch portraits that already failed before hydration (prerendered HTML).
  // Per the HTML spec, `img.decode()` rejects with EncodingError when an
  // already-complete image is in the broken state.
  useEffect(() => {
    if (!image) return;
    const img = portraitImgRef.current;
    if (!img?.complete || img.naturalWidth > 0 || !img.decode) return;
    let cancelled = false;
    img.decode().catch(() => {
      if (!cancelled) setFailedPortraitUrl(image);
    });
    return () => {
      cancelled = true;
    };
  }, [image]);

  useEffect(() => {
    if (!anchor) return;
    const idx = anchor.index - 1;
    const target =
      anchor.kind === 'moment'
        ? momentRefs.current[idx]
        : factRefs.current[idx];
    if (!target) return;
    if (anchor.kind === 'moment') setPinnedMomentIndex(idx);
    scrollIntoViewRespectingMotion(target);
  }, [anchor]);

  const genGroups = useMemo(
    () => groupByGeneration(env.contemporaries),
    [env.contemporaries],
  );
  const fieldGroups = useMemo(
    () => groupByField(env.contemporaries),
    [env.contemporaries],
  );
  const displayedEvents = useMemo(
    () => selectCuratedEvents(env.events),
    [env.events],
  );

  function focusMoment(index: number) {
    trackEvent('profile_timeline_click', { kind: 'moment' });
    setPinnedMomentIndex(index);
    scrollIntoViewRespectingMotion(momentRefs.current[index]);
  }

  function focusEvent(ev: LifetimeEvent) {
    trackEvent('profile_timeline_click', { kind: 'event' });
    setPinnedEventId(ev.id);
    scrollIntoViewRespectingMotion(eventRefs.current[ev.id]);
  }

  function renderPeerRow(peer: ContemporaryPerson) {
    const conn = peer.connection;
    const hoverPayload = connectionFromPeer(peer);
    const overlapText = peer.overlapAgeLabel
      ? `${peer.overlapAgeLabel} · ${m.profileOverlapYears({ years: peer.overlapYears })}`
      : null;
    const tooltipId = `${tooltipIdPrefix}-peer-${peer.person.id}`;
    const tooltipContent = (
      <span id={tooltipId} className={styles.itemTooltip} role="tooltip">
        <span className={styles.itemTooltipDate}>{peer.spanLabel}</span>
        {overlapText && (
          <span className={styles.itemTooltipSub}>{overlapText}</span>
        )}
      </span>
    );

    const commonHandlers = {
      onMouseEnter: () => {
        setTooltipDismissed(false);
        setHoveredConnection(hoverPayload);
      },
      onMouseLeave: () => {
        setTooltipDismissed(false);
        setHoveredConnection(null);
      },
      onFocus: () => {
        setTooltipDismissed(false);
        setHoveredConnection(hoverPayload);
      },
      onBlur: () => {
        setTooltipDismissed(false);
        setHoveredConnection(null);
      },
    };

    if (conn) {
      const inner = (
        <>
          <div className={styles.connectedPeerTop}>
            <span className={styles.dot} style={{ background: peer.color }} />
            <span className={styles.peerName}>
              {peer.person.name}
              {peer.hasProfile && (
                <span className={styles.profileBadge} aria-hidden="true">
                  {m.searchProfileBadge()}
                </span>
              )}
            </span>
          </div>
          <p className={styles.connReason}>{conn.reason}</p>
          {env.subjectType === 'person' && (
            <p className={styles.connectedPeerMeta}>
              {DOMAIN_LABELS[peer.person.occupationDomain]}
            </p>
          )}
        </>
      );

      return (
        <li
          key={peer.person.id}
          className={styles.peerItem}
          data-tooltip-dismissed={tooltipDismissed ? 'true' : undefined}
        >
          <a
            className={styles.connectedPeerCard}
            href={entityPageHref(peer.person)}
            aria-describedby={tooltipId}
            onClick={() =>
              trackEvent('profile_entity_click', {
                section: 'peers',
                target: peer.hasProfile ? 'profile' : 'overview',
              })
            }
            {...commonHandlers}
          >
            {inner}
          </a>
          {tooltipContent}
        </li>
      );
    }

    const rowInner = (
      <>
        <span className={styles.dot} style={{ background: peer.color }} />
        <span className={styles.peerText}>
          <span
            className={
              peer.hasProfile ? styles.peerName : styles.peerNameOverview
            }
          >
            {peer.person.name}
            {peer.hasProfile && (
              <span className={styles.profileBadge} aria-hidden="true">
                {m.searchProfileBadge()}
              </span>
            )}
          </span>
          <span className={styles.peerMeta}>
            {stripTrailingYears(peer.person.tagline)}
          </span>
        </span>
      </>
    );

    return (
      <li
        key={peer.person.id}
        className={styles.peerItem}
        data-tooltip-dismissed={tooltipDismissed ? 'true' : undefined}
      >
        <a
          className={styles.peerBtn}
          href={entityPageHref(peer.person)}
          aria-describedby={tooltipId}
          onClick={() =>
            trackEvent('profile_entity_click', {
              section: 'peers',
              target: peer.hasProfile ? 'profile' : 'overview',
            })
          }
          {...commonHandlers}
        >
          {rowInner}
        </a>
        {tooltipContent}
      </li>
    );
  }

  function renderNonContemporaryBand(
    title: string,
    subtitle: string,
    items: readonly ConnectedEntityItem[],
    temporalLabel: string,
  ) {
    if (items.length === 0) return null;
    return (
      <div className={styles.genBand}>
        <div className={styles.genBandHead}>
          <h4 className={styles.genBandTitle}>{title}</h4>
          <span className={styles.genBandSub}>{subtitle}</span>
        </div>
        <ul className={styles.peerList}>
          {items.map((c) => {
            const payload = connectionFromNonContemporary(c);
            const tooltipId = `${tooltipIdPrefix}-conn-${c.slug}`;
            const handlers = {
              onMouseEnter: () => {
                setTooltipDismissed(false);
                setHoveredConnection(payload);
              },
              onMouseLeave: () => {
                setTooltipDismissed(false);
                setHoveredConnection(null);
              },
              onFocus: () => {
                setTooltipDismissed(false);
                setHoveredConnection(payload);
              },
              onBlur: () => {
                setTooltipDismissed(false);
                setHoveredConnection(null);
              },
            };
            const inner = (
              <>
                <div className={styles.connectedPeerTop}>
                  <span
                    className={styles.dot}
                    style={{ background: c.color }}
                  />
                  <span className={styles.peerName}>
                    {c.name}
                    {c.hasProfile && (
                      <span className={styles.profileBadge} aria-hidden="true">
                        {m.searchProfileBadge()}
                      </span>
                    )}
                  </span>
                </div>
                <p className={styles.connReason}>{c.reason}</p>
                {c.occupationDomain && (
                  <p className={styles.connectedPeerMeta}>
                    {DOMAIN_LABELS[c.occupationDomain]}
                  </p>
                )}
              </>
            );

            return (
              <li
                key={c.slug}
                className={styles.peerItem}
                data-tooltip-dismissed={tooltipDismissed ? 'true' : undefined}
              >
                <a
                  className={styles.connectedPeerCard}
                  href={entityPageHref({
                    slug: c.slug,
                    hasProfile: c.hasProfile ? true : undefined,
                  })}
                  aria-describedby={tooltipId}
                  onClick={() =>
                    trackEvent('profile_entity_click', {
                      section: 'peers',
                      target: c.hasProfile ? 'profile' : 'overview',
                    })
                  }
                  {...handlers}
                >
                  {inner}
                </a>
                <span
                  id={tooltipId}
                  className={styles.itemTooltip}
                  role="tooltip"
                >
                  <span className={styles.itemTooltipDate}>{c.spanLabel}</span>
                  <span className={styles.itemTooltipSub}>{temporalLabel}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  const genLabels = {
    elders: { title: m.profileGenElders(), sub: m.profileGenEldersSub() },
    peers: { title: m.profileGenPeers(), sub: m.profileGenPeersSub() },
    rising: { title: m.profileGenRising(), sub: m.profileGenRisingSub() },
  };

  const hasAnyPeers =
    env.connections.peopleBefore.length > 0 ||
    env.connections.peopleAfter.length > 0 ||
    env.contemporaries.length > 0;

  const hasMoments = Boolean(profile && env.keyMoments.length > 0);
  const hasFacts = Boolean(profile && profile.interestingFacts.length > 0);
  const hasStoryBand = hasMoments || hasFacts;

  const pageStyle =
    timelineHeightPx !== null
      ? ({
          '--sticky-timeline-height': `${timelineHeightPx}px`,
        } as CSSProperties)
      : undefined;

  return (
    <main className={styles.page} style={pageStyle}>
      {/* 1. Masthead */}
      <header className={styles.masthead}>
        <div className={styles.mastheadMain}>
          {image && !portraitFailed && (
            <figure className={styles.portraitWrap}>
              <img
                ref={portraitImgRef}
                className={styles.portrait}
                src={portraitSrc(image)}
                alt={env.subject.name}
                width={176}
                height={216}
                fetchPriority="high"
                decoding="async"
                onError={() => setFailedPortraitUrl(image)}
              />
              {imageAttribution && (
                <figcaption className={styles.attribution}>
                  {imageAttribution}
                </figcaption>
              )}
            </figure>
          )}
          <div className={styles.mastheadCopy}>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>{env.subject.name}</h1>
              {wikipediaUrl && (
                <div className={styles.mastheadLinks}>
                  <a
                    className={styles.wikiLink}
                    href={wikipediaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackEvent('profile_external_link', { kind: 'wikipedia' })
                    }
                  >
                    {wikipediaLabel}
                  </a>
                </div>
              )}
            </div>

            <div className={styles.spanLine}>
              <span className={styles.spanDates}>{env.spanLabel}</span>
              {!env.isPoint && env.lifespanYears > 0 && (
                <>
                  <span className={styles.sep} aria-hidden="true">
                    ·
                  </span>
                  <span>
                    {env.subjectType === 'person'
                      ? env.isLiving
                        ? m.profileAgeYearsLiving({ years: env.lifespanYears })
                        : m.profileAgeYears({ years: env.lifespanYears })
                      : env.isLiving
                        ? `${m.profileAgeYears({ years: env.lifespanYears })} (${m.profileOngoing()})`
                        : m.profileAgeYears({ years: env.lifespanYears })}
                  </span>
                </>
              )}
            </div>

            {env.subject.tagline && (
              <p className={styles.tagline}>
                {stripTrailingYears(env.subject.tagline)}
              </p>
            )}

            <div className={styles.metaRow}>
              <span className={styles.domainMeta}>
                <span
                  className={styles.domainDot}
                  style={{ background: env.color }}
                  aria-hidden="true"
                />
                {env.categoryLabel}
              </span>
              {env.subject.regionTags.length > 0 && (
                <span className={styles.regions}>
                  {env.subject.regionTags
                    .map((r) => REGION_LABELS[r])
                    .join(' · ')}
                </span>
              )}
            </div>

            {profile ? (
              <p className={styles.overview}>
                <RichText text={profile.overview} />
              </p>
            ) : overview &&
              (overview.status === 'failed' ||
                overview.details?.description) ? (
              <div className={styles.overviewBlock}>
                {overview.status === 'failed' ? (
                  <div className={styles.overviewError}>
                    <p className={styles.overviewErrorText}>
                      {m.detailsLoadFailed()}
                    </p>
                    <button
                      type="button"
                      className={styles.retryBtn}
                      onClick={overview.onRetry}
                    >
                      {m.detailsRetry()}
                    </button>
                  </div>
                ) : (
                  overview.details?.description && (
                    <p className={styles.overview}>
                      {overview.details.description}
                    </p>
                  )
                )}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {/* 2. Story Band: Key Moments + Interesting Facts (curated Profiles only) */}
      {hasStoryBand && profile && (
        <section
          className={`${styles.storyBand} ${hasMoments && hasFacts ? '' : styles.storyBandSingle}`}
        >
          {hasMoments && (
            <div className={styles.momentsPanel}>
              <div className={styles.storyPanelHead}>
                <h2 className={styles.sectionTitle}>
                  {m.profileKeyMomentsHeading()}
                </h2>
              </div>
              <ol className={styles.momentsGrid}>
                {env.keyMoments.map((km) => {
                  const isAnchored =
                    anchor?.kind === 'moment' && anchor.index === km.index + 1;
                  const isActive =
                    activeMomentForCards === km.index || isAnchored;
                  return (
                    <li
                      key={km.index}
                      id={`moment-${km.index + 1}`}
                      ref={(el) => {
                        momentRefs.current[km.index] = el;
                      }}
                      className={`${styles.momentCard} ${isActive ? styles.momentCardActive : ''}`}
                      data-anchored={isAnchored || undefined}
                      onMouseEnter={() => setHoveredCardMomentIndex(km.index)}
                      onMouseLeave={() => setHoveredCardMomentIndex(null)}
                      onFocus={() => setHoveredCardMomentIndex(km.index)}
                      onBlur={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget)) {
                          setHoveredCardMomentIndex(null);
                        }
                      }}
                    >
                      <div className={styles.momentMeta}>
                        <span className={styles.momentDate}>{km.date}</span>
                        {km.ageLabel && (
                          <span className={styles.momentAge}>
                            {km.ageLabel}
                          </span>
                        )}
                      </div>
                      <div className={styles.momentBody}>
                        <h3 className={styles.momentTitle}>{km.title}</h3>
                        <p className={styles.momentText}>
                          <RichText text={km.text} />
                        </p>
                        {km.sourceUrl && (
                          <a
                            className={styles.sourceLink}
                            href={km.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() =>
                              trackEvent('profile_external_link', {
                                kind: 'source',
                              })
                            }
                          >
                            {m.profileSourceLink()}
                          </a>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {hasFacts && (
            <aside className={styles.factsPanel}>
              <div className={styles.storyPanelHead}>
                <h2 className={styles.sectionTitle}>
                  {m.profileInterestingFactsHeading()}
                </h2>
              </div>
              <ul className={styles.factList}>
                {profile.interestingFacts.map((fact, i) => {
                  const isAnchored =
                    anchor?.kind === 'fact' && anchor.index === i + 1;
                  return (
                    <li
                      key={fact.text}
                      id={`fact-${i + 1}`}
                      ref={(el) => {
                        factRefs.current[i] = el;
                      }}
                      className={`${styles.factItem} ${isAnchored ? styles.factItemAnchored : ''}`}
                      data-anchored={isAnchored || undefined}
                    >
                      {fact.isLegend && (
                        <span className={styles.legendBadge}>
                          {m.profileLegendBadge()}
                        </span>
                      )}
                      <p className={styles.factText}>
                        <RichText text={fact.text} />
                      </p>
                      {fact.sourceUrl && (
                        <a
                          className={styles.sourceLink}
                          href={fact.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            trackEvent('profile_external_link', {
                              kind: 'source',
                            })
                          }
                        >
                          {m.profileSourceLink()}
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </aside>
          )}
        </section>
      )}

      {/* 3. The World Around Them (Sticky Profile Timeline + Contemporaries & Events) */}
      <section className={styles.worldSection}>
        <div className={styles.worldHeader}>
          <h2 className={styles.worldTitle}>
            {m.profileWorldHeading({ name: env.subject.name })}
          </h2>
          <a
            className={styles.timelineBtn}
            href={timelineHref(env.subject.slug)}
            onClick={() =>
              trackEvent('profile_view_on_timeline', {
                entityType: env.subjectType,
              })
            }
          >
            <span>{m.profileViewOnTimeline()}</span>
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3.5 8h9m0 0L9 4.5M12.5 8 9 11.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </a>
        </div>

        <ProfileTimeline
          env={env}
          events={displayedEvents}
          highlightedMomentIndex={highlightedMomentForTimeline}
          highlightedEventId={highlightedEventForTimeline}
          hoveredConnection={hoveredConnection}
          onHoverMoment={setHoveredTimelineMomentIndex}
          onClickMoment={focusMoment}
          onHoverEvent={setHoveredTimelineEventId}
          onClickEvent={focusEvent}
          onHeightChange={setTimelineHeightPx}
        />

        <div className={styles.grid}>
          {/* Left Column: Generations & Connections (Person) or People Alive Then (Conflict/Milestone) */}
          <section className={styles.colCard}>
            <div className={styles.colHead}>
              <h3 className={styles.sectionTitle}>
                {env.subjectType === 'person'
                  ? m.profileGenerationsHeading()
                  : m.profilePeopleAliveHeading()}
              </h3>
            </div>

            {!hasAnyPeers ? (
              <p className={styles.empty}>{m.profileNoPeersMatch()}</p>
            ) : (
              <div className={styles.genBands}>
                {renderNonContemporaryBand(
                  m.profileGenBefore(),
                  m.profileGenBeforeSub({ name: env.subject.name }),
                  env.connections.peopleBefore,
                  m.profileLivedBefore(),
                )}

                {env.subjectType === 'person'
                  ? genGroups.map((group) => {
                      if (group.items.length === 0) return null;
                      const meta = genLabels[group.bucket];

                      return (
                        <div key={group.bucket} className={styles.genBand}>
                          <div className={styles.genBandHead}>
                            <h4 className={styles.genBandTitle}>
                              {meta.title}
                            </h4>
                            <span className={styles.genBandSub}>
                              {meta.sub}
                            </span>
                          </div>
                          <ul className={styles.peerList}>
                            {group.items.map((peer) => renderPeerRow(peer))}
                          </ul>
                        </div>
                      );
                    })
                  : fieldGroups.map((group) => (
                      <div key={group.domain} className={styles.genBand}>
                        <div className={styles.genBandHead}>
                          <h4 className={styles.genBandTitle}>
                            {DOMAIN_LABELS[group.domain]}
                          </h4>
                        </div>
                        <ul className={styles.peerList}>
                          {group.items.map((peer) => renderPeerRow(peer))}
                        </ul>
                      </div>
                    ))}

                {renderNonContemporaryBand(
                  m.profileGenAfter(),
                  m.profileGenAfterSub({ name: env.subject.name }),
                  env.connections.peopleAfter,
                  m.profileBornAfter(),
                )}
              </div>
            )}
          </section>

          {/* Right Column: World Events */}
          <section className={styles.colCard}>
            <div className={styles.colHead}>
              <h3 className={styles.sectionTitle}>
                {m.profileWorldEventsHeading()}
              </h3>
            </div>

            {displayedEvents.length === 0 ? (
              <p className={styles.empty}>{m.profileNoEventsMatch()}</p>
            ) : (
              <ol className={styles.eventLedger}>
                {displayedEvents.map((ev) => {
                  const isEvHighlighted = activeEventForList === ev.id;
                  const kindLabel =
                    ev.kind === 'conflict'
                      ? m.profileEventConflict()
                      : m.profileEventMilestone();
                  const tagline = stripTrailingYears(ev.tagline);
                  const evHandlers = {
                    onMouseEnter: () => setHoveredListEventId(ev.id),
                    onMouseLeave: () => setHoveredListEventId(null),
                    onFocus: () => setHoveredListEventId(ev.id),
                    onBlur: () => setHoveredListEventId(null),
                  };

                  const isConnected = Boolean(ev.connection);
                  const rowInner = (
                    <>
                      <span className={styles.evDateCol}>
                        <span
                          className={
                            isConnected ? styles.evDateConnected : styles.evDate
                          }
                        >
                          {ev.dateLabel}
                        </span>
                        {ev.ageLabel && (
                          <span className={styles.evAge}>{ev.ageLabel}</span>
                        )}
                      </span>
                      <span className={styles.evMarkerCol} aria-hidden="true">
                        <span
                          className={ev.isPoint ? styles.evPoint : styles.evBar}
                          style={{ background: ev.color }}
                        />
                      </span>
                      <span className={styles.evBody}>
                        <span
                          className={
                            ev.hasProfile
                              ? styles.evName
                              : styles.evNameOverview
                          }
                        >
                          {ev.name}
                          {ev.hasProfile && (
                            <span
                              className={styles.profileBadge}
                              aria-hidden="true"
                            >
                              {m.searchProfileBadge()}
                            </span>
                          )}
                        </span>
                        {ev.connection ? (
                          <span className={styles.evReason}>
                            {ev.connection.reason}
                          </span>
                        ) : (
                          <span className={styles.evMeta}>
                            {tagline || kindLabel}
                          </span>
                        )}
                      </span>
                    </>
                  );

                  const rowClass = `${isConnected ? styles.connectedEventRow : styles.eventRow} ${isEvHighlighted ? styles.eventHighlighted : ''}`;

                  return (
                    <li
                      key={ev.id}
                      className={styles.eventItem}
                      data-connected={isConnected || undefined}
                      data-event-highlighted={isEvHighlighted || undefined}
                      ref={(el) => {
                        eventRefs.current[ev.id] = el;
                      }}
                    >
                      <a
                        className={rowClass}
                        href={entityPageHref({
                          slug: ev.slug,
                          hasProfile: ev.hasProfile ? true : undefined,
                        })}
                        onClick={() =>
                          trackEvent('profile_entity_click', {
                            section: 'events',
                            target: ev.hasProfile ? 'profile' : 'overview',
                          })
                        }
                        {...evHandlers}
                      >
                        {rowInner}
                      </a>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </section>
    </main>
  );
}
