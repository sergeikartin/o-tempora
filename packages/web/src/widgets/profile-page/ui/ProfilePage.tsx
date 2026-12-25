import type { MarkDataset, Profile } from '@o-tempora/shared-types';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DOMAIN_LABELS,
  profilePageHref,
  REGION_LABELS,
  TIMELINE_HREF,
} from '../../../shared/config';
import {
  entityLinkSearch,
  type ProfileAnchor,
  type TimelineEntity,
} from '../../../shared/lib/entity';
import { scrollIntoViewRespectingMotion } from '../../../shared/lib/motion';
import { trackEvent } from '../../../shared/lib/track-event';
import { m } from '../../../shared/paraglide/messages.js';
import { RichText } from '../../../shared/ui';
import {
  buildProfileEnvironment,
  type ConnectedEntityItem,
  type ContemporaryPerson,
  type EventFilterMode,
  filterContemporaries,
  type GeoScope,
  groupByField,
  groupByGeneration,
  type LifetimeEvent,
  type PeerScope,
  selectEventsByMode,
  stripTrailingYears,
} from '../model/environment';
import styles from './ProfilePage.module.css';
import {
  type HoveredTimelineConnection,
  ProfileTimeline,
} from './ProfileTimeline';

const PEER_COLLAPSE_LIMIT = 8;

interface PeekItem {
  id: string;
  name: string;
  dates: string;
  sublabel?: string;
  tagline: string;
  slug: string;
}

export interface ProfilePageProps {
  subject: TimelineEntity;
  profile: Profile;
  dataset: MarkDataset;
  anchor?: ProfileAnchor;
}

function portraitSrc(url: string): string {
  return url.includes('?') ? `${url}&width=500` : `${url}?width=500`;
}

function timelineEntityHref(slug: string): string {
  return `${TIMELINE_HREF}${entityLinkSearch(slug)}`;
}

function connectionFromPeer(
  peer: ContemporaryPerson,
): HoveredTimelineConnection {
  return {
    kind: 'person',
    id: peer.person.id,
    name: peer.person.name,
    color: peer.color,
    startYear: peer.birthYear,
    endYear: peer.deathYear,
    spanLabel: peer.spanLabel,
    overlapLabel: peer.overlapAgeLabel
      ? `${peer.overlapAgeLabel} · ${m.profileOverlapYears({ years: peer.overlapYears })}`
      : undefined,
    relationToLife: 'during',
    reason: peer.connection?.reason ?? peer.person.tagline,
  };
}

function connectionFromNonContemporary(
  c: ConnectedEntityItem,
): HoveredTimelineConnection {
  return {
    kind: 'person',
    id: c.slug,
    name: c.name,
    color: c.color,
    startYear: c.startYear,
    endYear: c.endYear,
    spanLabel: c.spanLabel,
    relationToLife: c.relationToLife,
    reason: c.reason,
  };
}

export function ProfilePage({
  subject,
  profile,
  dataset,
  anchor,
}: ProfilePageProps) {
  const env = useMemo(
    () => buildProfileEnvironment(subject, profile, dataset),
    [subject, profile, dataset],
  );
  const [geoScope, setGeoScope] = useState<GeoScope>('nearby');
  const [peerScope, setPeerScope] = useState<PeerScope>('profiled');
  const [eventMode, setEventMode] = useState<EventFilterMode>('relevant');
  const [hoveredConnection, setHoveredConnection] =
    useState<HoveredTimelineConnection | null>(null);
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
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const [peek, setPeek] = useState<PeekItem | null>(null);
  const [portraitFailed, setPortraitFailed] = useState(false);

  const momentRefs = useRef<Record<number, HTMLElement | null>>({});
  const factRefs = useRef<Record<number, HTMLElement | null>>({});
  const eventRefs = useRef<Record<string, HTMLElement | null>>({});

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

  const peers = useMemo(
    () => filterContemporaries(env.contemporaries, peerScope, geoScope),
    [env.contemporaries, peerScope, geoScope],
  );

  const genGroups = useMemo(() => groupByGeneration(peers), [peers]);
  const fieldGroups = useMemo(() => groupByField(peers), [peers]);

  const relevantEvents = useMemo(
    () => selectEventsByMode(env.events, 'relevant', 10),
    [env.events],
  );
  const connectedEvents = useMemo(
    () => selectEventsByMode(env.events, 'connected'),
    [env.events],
  );
  const nearbyEvents = useMemo(
    () => selectEventsByMode(env.events, 'nearby'),
    [env.events],
  );
  const displayedEvents = useMemo(() => {
    if (eventMode === 'relevant') return relevantEvents;
    if (eventMode === 'connected') return connectedEvents;
    if (eventMode === 'nearby') return nearbyEvents;
    return env.events;
  }, [eventMode, relevantEvents, connectedEvents, nearbyEvents, env.events]);

  const toggleGroup = (key: string) =>
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));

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

  function togglePeerPeek(peer: ContemporaryPerson) {
    if (peek?.id !== peer.person.id) {
      trackEvent('profile_entity_click', { section: 'peers', target: 'peek' });
    }
    setPeek((prev) =>
      prev?.id === peer.person.id
        ? null
        : {
            id: peer.person.id,
            name: peer.person.name,
            dates: peer.spanLabel,
            sublabel: peer.overlapAgeLabel
              ? `${peer.overlapAgeLabel} · ${m.profileOverlapYears({ years: peer.overlapYears })}`
              : undefined,
            tagline: stripTrailingYears(peer.person.tagline),
            slug: peer.person.slug,
          },
    );
  }

  function renderInlinePeek(itemId: string) {
    if (!peek || peek.id !== itemId) return null;
    return (
      <div className={styles.inlinePeek} data-inline-peek={itemId}>
        <div className={styles.inlinePeekHead}>
          <span className={styles.inlinePeekDates}>{peek.dates}</span>
          {peek.sublabel && (
            <span className={styles.inlinePeekSub}>{peek.sublabel}</span>
          )}
        </div>
        {peek.tagline && (
          <p className={styles.inlinePeekTagline}>{peek.tagline}</p>
        )}
        <a
          className={styles.inlinePeekLink}
          href={timelineEntityHref(peek.slug)}
          onClick={() =>
            trackEvent('profile_entity_click', {
              section: 'peers',
              target: 'timeline',
            })
          }
        >
          {m.profileOpenOnTimeline()}
        </a>
      </div>
    );
  }

  function renderPeerRow(peer: ContemporaryPerson) {
    const conn = peer.connection;
    const hoverPayload = connectionFromPeer(peer);
    const overlapText = peer.overlapAgeLabel
      ? `${peer.overlapAgeLabel} · ${m.profileOverlapYears({ years: peer.overlapYears })}`
      : null;
    const tooltipContent = (
      <span className={styles.itemTooltip} role="tooltip">
        <span className={styles.itemTooltipDate}>{peer.spanLabel}</span>
        {overlapText && (
          <span className={styles.itemTooltipSub}>{overlapText}</span>
        )}
      </span>
    );

    const commonHandlers = {
      onMouseEnter: () => setHoveredConnection(hoverPayload),
      onMouseLeave: () => setHoveredConnection(null),
      onFocus: () => setHoveredConnection(hoverPayload),
      onBlur: () => setHoveredConnection(null),
    };

    if (conn) {
      const inner = (
        <>
          <div className={styles.connectedPeerTop}>
            <span className={styles.dot} style={{ background: peer.color }} />
            <span className={styles.peerName}>
              {peer.person.name}
              {peer.hasProfile && (
                <span className={styles.profilePip} aria-hidden="true" />
              )}
            </span>
          </div>
          <p className={styles.connReason}>{conn.reason}</p>
          <p className={styles.connectedPeerMeta}>
            {DOMAIN_LABELS[peer.person.occupationDomain]}
          </p>
        </>
      );

      return (
        <li key={peer.person.id} className={styles.peerItem}>
          {peer.hasProfile ? (
            <a
              className={styles.connectedPeerCard}
              href={profilePageHref(peer.person.slug)}
              onClick={() =>
                trackEvent('profile_entity_click', {
                  section: 'peers',
                  target: 'profile',
                })
              }
              {...commonHandlers}
            >
              {inner}
            </a>
          ) : (
            <button
              type="button"
              className={styles.connectedPeerCard}
              onClick={() => togglePeerPeek(peer)}
              aria-expanded={peek?.id === peer.person.id}
              {...commonHandlers}
            >
              {inner}
            </button>
          )}
          {tooltipContent}
          {!peer.hasProfile && renderInlinePeek(peer.person.id)}
        </li>
      );
    }

    const rowInner = (
      <>
        <span className={styles.dot} style={{ background: peer.color }} />
        <span className={styles.peerText}>
          <span className={styles.peerName}>
            {peer.person.name}
            {peer.hasProfile && (
              <span className={styles.profilePip} aria-hidden="true" />
            )}
          </span>
          <span className={styles.peerMeta}>
            {stripTrailingYears(peer.person.tagline)}
          </span>
        </span>
      </>
    );

    return (
      <li key={peer.person.id} className={styles.peerItem}>
        {peer.hasProfile ? (
          <a
            className={styles.peerBtn}
            href={profilePageHref(peer.person.slug)}
            onClick={() =>
              trackEvent('profile_entity_click', {
                section: 'peers',
                target: 'profile',
              })
            }
            {...commonHandlers}
          >
            {rowInner}
          </a>
        ) : (
          <button
            type="button"
            className={styles.peerBtn}
            onClick={() => togglePeerPeek(peer)}
            aria-expanded={peek?.id === peer.person.id}
            {...commonHandlers}
          >
            {rowInner}
          </button>
        )}
        {tooltipContent}
        {!peer.hasProfile && renderInlinePeek(peer.person.id)}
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
            const handlers = {
              onMouseEnter: () => setHoveredConnection(payload),
              onMouseLeave: () => setHoveredConnection(null),
              onFocus: () => setHoveredConnection(payload),
              onBlur: () => setHoveredConnection(null),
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
                      <span className={styles.profilePip} aria-hidden="true" />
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
              <li key={c.slug} className={styles.peerItem}>
                {c.hasProfile ? (
                  <a
                    className={styles.connectedPeerCard}
                    href={profilePageHref(c.slug)}
                    onClick={() =>
                      trackEvent('profile_entity_click', {
                        section: 'peers',
                        target: 'profile',
                      })
                    }
                    {...handlers}
                  >
                    {inner}
                  </a>
                ) : (
                  <button
                    type="button"
                    className={styles.connectedPeerCard}
                    onClick={() => {
                      if (peek?.id !== c.slug) {
                        trackEvent('profile_entity_click', {
                          section: 'peers',
                          target: 'peek',
                        });
                      }
                      setPeek((prev) =>
                        prev?.id === c.slug
                          ? null
                          : {
                              id: c.slug,
                              name: c.name,
                              dates: c.spanLabel,
                              sublabel: temporalLabel,
                              tagline: stripTrailingYears(c.tagline),
                              slug: c.slug,
                            },
                      );
                    }}
                    aria-expanded={peek?.id === c.slug}
                    {...handlers}
                  >
                    {inner}
                  </button>
                )}
                <span className={styles.itemTooltip} role="tooltip">
                  <span className={styles.itemTooltipDate}>{c.spanLabel}</span>
                  <span className={styles.itemTooltipSub}>{temporalLabel}</span>
                </span>
                {!c.hasProfile && renderInlinePeek(c.slug)}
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
    peers.length > 0;

  return (
    <main className={styles.page}>
      {/* 1. Masthead */}
      <header className={styles.masthead}>
        <div className={styles.mastheadMain}>
          {profile.image && !portraitFailed && (
            <figure className={styles.portraitWrap}>
              <img
                className={styles.portrait}
                src={portraitSrc(profile.image)}
                alt={env.subject.name}
                width={220}
                height={270}
                onError={() => setPortraitFailed(true)}
              />
              {profile.imageAttribution && (
                <figcaption className={styles.attribution}>
                  {profile.imageAttribution}
                </figcaption>
              )}
            </figure>
          )}
          <div className={styles.mastheadCopy}>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>{env.subject.name}</h1>
              <div className={styles.mastheadLinks}>
                <a
                  className={styles.timelineBtn}
                  href={timelineEntityHref(env.subject.slug)}
                  onClick={() =>
                    trackEvent('profile_view_on_timeline', {
                      entityType: env.subjectType,
                    })
                  }
                >
                  {m.profileViewOnTimeline()}
                </a>
                <a
                  className={styles.wikiLink}
                  href={profile.wikipediaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackEvent('profile_external_link', { kind: 'wikipedia' })
                  }
                >
                  {m.profileWikipedia()}
                </a>
              </div>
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
              {env.subject.tagline && (
                <>
                  <span className={styles.sep} aria-hidden="true">
                    ·
                  </span>
                  <span>{stripTrailingYears(env.subject.tagline)}</span>
                </>
              )}
            </div>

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
                <>
                  <span className={styles.sep} aria-hidden="true">
                    ·
                  </span>
                  <span className={styles.regions}>
                    {env.subject.regionTags
                      .map((r) => REGION_LABELS[r])
                      .join(' · ')}
                  </span>
                </>
              )}
            </div>

            <p className={styles.overview}>
              <RichText text={profile.overview} />
            </p>
          </div>
        </div>
      </header>

      {/* 2. Story Band: Key Moments + Interesting Facts */}
      <section className={styles.storyBand}>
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
              const isActive = activeMomentForCards === km.index || isAnchored;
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
                >
                  <div className={styles.momentMeta}>
                    <span className={styles.momentDate}>{km.date}</span>
                    {km.ageLabel && (
                      <span className={styles.momentAge}>{km.ageLabel}</span>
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
                        trackEvent('profile_external_link', { kind: 'source' })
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
      </section>

      {/* 3. Sticky Profile Timeline */}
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
      />

      {/* 4. The World Around Them */}
      <section className={styles.worldSection}>
        <div className={styles.worldHeader}>
          <h2 className={styles.worldTitle}>
            {m.profileWorldHeading({ name: env.subject.name })}
          </h2>
          <div className={styles.scopeControls}>
            <div className={styles.pillGroup}>
              <button
                type="button"
                className={
                  geoScope === 'nearby' ? styles.pillActive : styles.pill
                }
                aria-pressed={geoScope === 'nearby'}
                onClick={() => {
                  if (geoScope !== 'nearby') {
                    trackEvent('profile_filter_change', {
                      filter: 'geo',
                      value: 'nearby',
                    });
                  }
                  setGeoScope('nearby');
                }}
              >
                {m.profileScopeNearby()}
              </button>
              <button
                type="button"
                className={geoScope === 'all' ? styles.pillActive : styles.pill}
                aria-pressed={geoScope === 'all'}
                onClick={() => {
                  if (geoScope !== 'all') {
                    trackEvent('profile_filter_change', {
                      filter: 'geo',
                      value: 'all',
                    });
                  }
                  setGeoScope('all');
                }}
              >
                {m.profileScopeWorld()}
              </button>
            </div>
            <div className={styles.pillGroup}>
              <button
                type="button"
                className={
                  peerScope === 'profiled' ? styles.pillActive : styles.pill
                }
                aria-pressed={peerScope === 'profiled'}
                onClick={() => {
                  if (peerScope !== 'profiled') {
                    trackEvent('profile_filter_change', {
                      filter: 'peers',
                      value: 'profiled',
                    });
                  }
                  setPeerScope('profiled');
                }}
              >
                {m.profileScopeProfiled()}
              </button>
              <button
                type="button"
                className={
                  peerScope === 'all' ? styles.pillActive : styles.pill
                }
                aria-pressed={peerScope === 'all'}
                onClick={() => {
                  if (peerScope !== 'all') {
                    trackEvent('profile_filter_change', {
                      filter: 'peers',
                      value: 'all',
                    });
                  }
                  setPeerScope('all');
                }}
              >
                {m.profileScopeAllPeers()}
              </button>
            </div>
          </div>
        </div>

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
                      const isExpanded = Boolean(expandedGroups[group.bucket]);
                      const visibleItems = isExpanded
                        ? group.items
                        : group.items.slice(0, PEER_COLLAPSE_LIMIT);
                      const hiddenCount =
                        group.items.length - visibleItems.length;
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
                            {visibleItems.map((peer) => renderPeerRow(peer))}
                          </ul>
                          {hiddenCount > 0 && (
                            <button
                              type="button"
                              className={styles.moreBtn}
                              onClick={() => toggleGroup(group.bucket)}
                            >
                              {m.profileShowMore({ count: hiddenCount })}
                            </button>
                          )}
                          {isExpanded &&
                            group.items.length > PEER_COLLAPSE_LIMIT && (
                              <button
                                type="button"
                                className={styles.moreBtn}
                                onClick={() => toggleGroup(group.bucket)}
                              >
                                {m.profileShowLess()}
                              </button>
                            )}
                        </div>
                      );
                    })
                  : fieldGroups.map((group) => {
                      const groupKey = `field-${group.domain}`;
                      const isExpanded = Boolean(expandedGroups[groupKey]);
                      const visibleItems = isExpanded
                        ? group.items
                        : group.items.slice(0, PEER_COLLAPSE_LIMIT);
                      const hiddenCount =
                        group.items.length - visibleItems.length;

                      return (
                        <div key={group.domain} className={styles.genBand}>
                          <div className={styles.genBandHead}>
                            <h4 className={styles.genBandTitle}>
                              {DOMAIN_LABELS[group.domain]}
                            </h4>
                          </div>
                          <ul className={styles.peerList}>
                            {visibleItems.map((peer) => renderPeerRow(peer))}
                          </ul>
                          {hiddenCount > 0 && (
                            <button
                              type="button"
                              className={styles.moreBtn}
                              onClick={() => toggleGroup(groupKey)}
                            >
                              {m.profileShowMore({ count: hiddenCount })}
                            </button>
                          )}
                          {isExpanded &&
                            group.items.length > PEER_COLLAPSE_LIMIT && (
                              <button
                                type="button"
                                className={styles.moreBtn}
                                onClick={() => toggleGroup(groupKey)}
                              >
                                {m.profileShowLess()}
                              </button>
                            )}
                        </div>
                      );
                    })}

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

            <div className={styles.eventFilters} role="tablist">
              {(
                [
                  [
                    'relevant',
                    m.profileEventFilterRelevant({
                      count: relevantEvents.length,
                    }),
                  ],
                  ...(connectedEvents.length > 0
                    ? ([
                        [
                          'connected',
                          m.profileEventFilterConnected({
                            count: connectedEvents.length,
                          }),
                        ],
                      ] as const)
                    : []),
                  [
                    'nearby',
                    m.profileEventFilterNearby({ count: nearbyEvents.length }),
                  ],
                  [
                    'all',
                    m.profileEventFilterAll({ count: env.events.length }),
                  ],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={eventMode === key}
                  className={
                    eventMode === key
                      ? styles.evFilterActive
                      : styles.evFilterBtn
                  }
                  onClick={() => {
                    if (eventMode !== key) {
                      trackEvent('profile_filter_change', {
                        filter: 'events',
                        value: key,
                      });
                    }
                    setEventMode(key);
                    setPinnedEventId(null);
                  }}
                >
                  {label}
                </button>
              ))}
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
                        <span className={styles.evName}>
                          {ev.name}
                          {ev.hasProfile && (
                            <span
                              className={styles.profilePip}
                              aria-hidden="true"
                            />
                          )}
                          {ev.isSubConflict && (
                            <span className={styles.connDir}>
                              {m.profilePartOfBadge()}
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
                      data-event-highlighted={isEvHighlighted || undefined}
                      ref={(el) => {
                        eventRefs.current[ev.id] = el;
                      }}
                    >
                      <a
                        className={rowClass}
                        href={
                          ev.hasProfile
                            ? profilePageHref(ev.slug)
                            : timelineEntityHref(ev.slug)
                        }
                        onClick={() =>
                          trackEvent('profile_entity_click', {
                            section: 'events',
                            target: ev.hasProfile ? 'profile' : 'timeline',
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
