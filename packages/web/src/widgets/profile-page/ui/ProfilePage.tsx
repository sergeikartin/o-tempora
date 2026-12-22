import type { Profile } from '@o-tempora/shared-types';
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
} from '../../../shared/lib/entity';
import { m } from '../../../shared/paraglide/messages.js';
import { RichText } from '../../../shared/ui';
import {
  type ConnectedEntityItem,
  type ContemporaryPerson,
  type EventFilterMode,
  filterContemporaries,
  type GeoScope,
  groupByField,
  groupByGeneration,
  type LifetimeEvent,
  type PeerScope,
  type ProfileEnvironment,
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
  env: ProfileEnvironment;
  profile: Profile;
  anchor?: ProfileAnchor;
}

function directionLabel(dir: 'outgoing' | 'incoming' | 'both'): string {
  if (dir === 'incoming') return m.profileDirIncoming();
  if (dir === 'both') return m.profileDirMutual();
  return m.profileDirOutgoing();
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

export function ProfilePage({ env, profile, anchor }: ProfilePageProps) {
  const [geoScope, setGeoScope] = useState<GeoScope>('nearby');
  const [peerScope, setPeerScope] = useState<PeerScope>('profiled');
  const [eventMode, setEventMode] = useState<EventFilterMode>('relevant');
  const [hoveredConnection, setHoveredConnection] =
    useState<HoveredTimelineConnection | null>(null);
  const [highlightedMoment, setHighlightedMoment] = useState<number | null>(
    anchor?.kind === 'moment' ? anchor.index - 1 : null,
  );
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(
    null,
  );
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const [peek, setPeek] = useState<PeekItem | null>(null);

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
    if (anchor.kind === 'moment') setHighlightedMoment(idx);
    const prefersReducedMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    target.scrollIntoView?.({
      block: 'center',
      behavior: prefersReducedMotion ? 'instant' : 'smooth',
    });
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
    setHighlightedMoment(index);
    const prefersReducedMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    momentRefs.current[index]?.scrollIntoView?.({
      behavior: prefersReducedMotion ? 'instant' : 'smooth',
      block: 'center',
    });
  }

  function openEventPeek(ev: LifetimeEvent) {
    setPeek((prev) =>
      prev?.id === ev.id
        ? null
        : {
            id: ev.id,
            name: ev.name,
            dates: ev.ageLabel
              ? `${ev.dateLabel} · ${ev.ageLabel}`
              : ev.dateLabel,
            tagline: ev.connection?.reason ?? ev.tagline,
            slug: ev.slug,
          },
    );
  }

  function focusEvent(ev: LifetimeEvent) {
    setHighlightedEventId(ev.id);
    if (!ev.hasProfile) openEventPeek(ev);
    const el = eventRefs.current[ev.id];
    if (el) {
      const prefersReducedMotion = window.matchMedia?.(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      el.scrollIntoView?.({
        behavior: prefersReducedMotion ? 'instant' : 'smooth',
        block: 'center',
      });
    }
  }

  function togglePeerPeek(peer: ContemporaryPerson) {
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
                <span className={styles.profilePip} aria-hidden="true">
                  ●
                </span>
              )}
            </span>
            <span className={styles.connDir}>
              {directionLabel(conn.direction)}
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
              <span className={styles.profilePip} aria-hidden="true">
                ●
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
      <li key={peer.person.id} className={styles.peerItem}>
        {peer.hasProfile ? (
          <a
            className={styles.peerBtn}
            href={profilePageHref(peer.person.slug)}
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
                      <span className={styles.profilePip} aria-hidden="true">
                        ●
                      </span>
                    )}
                  </span>
                  <span className={styles.connDir}>
                    {directionLabel(c.direction)}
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
                    {...handlers}
                  >
                    {inner}
                  </a>
                ) : (
                  <button
                    type="button"
                    className={styles.connectedPeerCard}
                    onClick={() =>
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
                      )
                    }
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
          {profile.image && (
            <figure className={styles.portraitWrap}>
              <img
                className={styles.portrait}
                src={portraitSrc(profile.image)}
                alt={env.subject.name}
                width={220}
                height={270}
              />
              {profile.imageAttribution && (
                <figcaption className={styles.attribution}>
                  {profile.imageAttribution}
                </figcaption>
              )}
            </figure>
          )}
          <div className={styles.mastheadCopy}>
            <div className={styles.eyebrowRow}>
              <span
                className={styles.domainTag}
                style={{ borderColor: env.color, color: env.color }}
              >
                {env.categoryLabel}
              </span>
              {env.subject.regionTags.length > 0 && (
                <span className={styles.regions}>
                  {env.subject.regionTags
                    .map((r) => REGION_LABELS[r])
                    .join(' · ')}
                </span>
              )}
              <div className={styles.mastheadLinks}>
                <a
                  className={styles.timelineBtn}
                  href={timelineEntityHref(env.subject.slug)}
                >
                  {m.profileViewOnTimeline()}
                </a>
                <a
                  className={styles.wikiLink}
                  href={profile.wikipediaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {m.profileWikipedia()}
                </a>
              </div>
            </div>

            <h1 className={styles.title}>{env.subject.name}</h1>

            <div className={styles.spanLine}>
              <span>{env.spanLabel}</span>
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

            <p className={styles.overview}>
              <RichText text={profile.overview} />
            </p>
          </div>
        </div>
      </header>

      {/* 2. Sticky Profile Timeline */}
      <ProfileTimeline
        env={env}
        events={displayedEvents}
        highlightedMomentIndex={highlightedMoment}
        highlightedEventId={highlightedEventId}
        hoveredConnection={hoveredConnection}
        onHoverMoment={setHighlightedMoment}
        onClickMoment={focusMoment}
        onHoverEvent={setHighlightedEventId}
        onClickEvent={focusEvent}
      />

      {/* 3. Story Band: Key Moments + Interesting Facts */}
      <section className={styles.storyBand}>
        <div className={styles.momentsPanel}>
          <div className={styles.storyPanelHead}>
            <h2 className={styles.sectionTitle}>
              {m.profileKeyMomentsHeading()}
            </h2>
            <span className={styles.storyCount}>
              {m.profileMomentsCount({ count: env.keyMoments.length })}
            </span>
          </div>
          <ol className={styles.momentsGrid}>
            {env.keyMoments.map((km) => {
              const isAnchored =
                anchor?.kind === 'moment' && anchor.index === km.index + 1;
              const isActive = highlightedMoment === km.index || isAnchored;
              return (
                <li
                  key={km.index}
                  id={`moment-${km.index + 1}`}
                  ref={(el) => {
                    momentRefs.current[km.index] = el;
                  }}
                  className={`${styles.momentCard} ${isActive ? styles.momentCardActive : ''}`}
                  data-anchored={isAnchored || undefined}
                  onMouseEnter={() => setHighlightedMoment(km.index)}
                  onMouseLeave={() => setHighlightedMoment(null)}
                >
                  <div className={styles.momentMeta}>
                    <span className={styles.momentDate}>{km.date}</span>
                    {km.ageLabel && (
                      <span className={styles.momentAge}>{km.ageLabel}</span>
                    )}
                  </div>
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
                    >
                      {m.profileSourceLink()}
                    </a>
                  )}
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
            <span className={styles.storyCount}>
              {m.profileFactsCount({ count: profile.interestingFacts.length })}
            </span>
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
                onClick={() => setGeoScope('nearby')}
              >
                {m.profileScopeNearby()}
              </button>
              <button
                type="button"
                className={geoScope === 'all' ? styles.pillActive : styles.pill}
                aria-pressed={geoScope === 'all'}
                onClick={() => setGeoScope('all')}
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
                onClick={() => setPeerScope('profiled')}
              >
                {m.profileScopeProfiled()}
              </button>
              <button
                type="button"
                className={
                  peerScope === 'all' ? styles.pillActive : styles.pill
                }
                aria-pressed={peerScope === 'all'}
                onClick={() => setPeerScope('all')}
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
                  onClick={() => setEventMode(key)}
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
                  const isEvHighlighted = highlightedEventId === ev.id;
                  const kindLabel =
                    ev.kind === 'conflict'
                      ? m.profileEventConflict()
                      : m.profileEventMilestone();
                  const evHandlers = {
                    onMouseEnter: () => setHighlightedEventId(ev.id),
                    onMouseLeave: () => setHighlightedEventId(null),
                    onFocus: () => setHighlightedEventId(ev.id),
                    onBlur: () => setHighlightedEventId(null),
                  };

                  if (ev.connection) {
                    const cardInner = (
                      <>
                        <div className={styles.connectedEventTop}>
                          <span
                            className={
                              ev.isPoint ? styles.evPoint : styles.evBar
                            }
                            style={{ background: ev.color }}
                          />
                          <span className={styles.evName}>
                            {ev.name}
                            {ev.hasProfile && (
                              <span
                                className={styles.profilePip}
                                aria-hidden="true"
                              >
                                ●
                              </span>
                            )}
                          </span>
                          <span className={styles.connDir}>
                            {directionLabel(ev.connection.direction)}
                          </span>
                          {ev.isSubConflict && (
                            <span className={styles.connDir}>
                              {m.profilePartOfBadge()}
                            </span>
                          )}
                        </div>
                        <p className={styles.connReason}>
                          {ev.connection.reason}
                        </p>
                        <p className={styles.connectedEventMeta}>{kindLabel}</p>
                      </>
                    );

                    return (
                      <li
                        key={ev.id}
                        className={styles.eventItem}
                        ref={(el) => {
                          eventRefs.current[ev.id] = el;
                        }}
                      >
                        {ev.hasProfile ? (
                          <a
                            className={`${styles.connectedEventCard} ${isEvHighlighted ? styles.eventHighlighted : ''}`}
                            href={profilePageHref(ev.slug)}
                            {...evHandlers}
                          >
                            {cardInner}
                          </a>
                        ) : (
                          <button
                            type="button"
                            className={`${styles.connectedEventCard} ${isEvHighlighted ? styles.eventHighlighted : ''}`}
                            onClick={() => openEventPeek(ev)}
                            aria-expanded={peek?.id === ev.id}
                            {...evHandlers}
                          >
                            {cardInner}
                          </button>
                        )}
                        <span className={styles.itemTooltip} role="tooltip">
                          <span className={styles.itemTooltipDate}>
                            {ev.dateLabel}
                          </span>
                          {ev.ageLabel && (
                            <span className={styles.itemTooltipSub}>
                              {ev.ageLabel}
                            </span>
                          )}
                        </span>
                        {!ev.hasProfile && renderInlinePeek(ev.id)}
                      </li>
                    );
                  }

                  const rowInner = (
                    <>
                      <span
                        className={ev.isPoint ? styles.evPoint : styles.evBar}
                        style={{ background: ev.color }}
                      />
                      <span className={styles.evBody}>
                        <span className={styles.evName}>
                          {ev.name}
                          {ev.hasProfile && (
                            <span
                              className={styles.profilePip}
                              aria-hidden="true"
                            >
                              ●
                            </span>
                          )}
                          {ev.isSubConflict && (
                            <span className={styles.connDir}>
                              {m.profilePartOfBadge()}
                            </span>
                          )}
                        </span>
                        <span className={styles.evMeta}>
                          {kindLabel}
                          {ev.isNearby ? ` · ${m.profileEventNearby()}` : ''}
                        </span>
                      </span>
                    </>
                  );

                  return (
                    <li
                      key={ev.id}
                      className={styles.eventItem}
                      ref={(el) => {
                        eventRefs.current[ev.id] = el;
                      }}
                    >
                      {ev.hasProfile ? (
                        <a
                          className={`${styles.eventRow} ${isEvHighlighted ? styles.eventHighlighted : ''}`}
                          href={profilePageHref(ev.slug)}
                          {...evHandlers}
                        >
                          {rowInner}
                        </a>
                      ) : (
                        <button
                          type="button"
                          className={`${styles.eventRow} ${isEvHighlighted ? styles.eventHighlighted : ''}`}
                          onClick={() => openEventPeek(ev)}
                          aria-expanded={peek?.id === ev.id}
                          {...evHandlers}
                        >
                          {rowInner}
                        </button>
                      )}
                      <span className={styles.itemTooltip} role="tooltip">
                        <span className={styles.itemTooltipDate}>
                          {ev.dateLabel}
                        </span>
                        {ev.ageLabel && (
                          <span className={styles.itemTooltipSub}>
                            {ev.ageLabel}
                          </span>
                        )}
                      </span>
                      {!ev.hasProfile && renderInlinePeek(ev.id)}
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
