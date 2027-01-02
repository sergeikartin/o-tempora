import {
  type CSSProperties,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  LANE_CAPTION_GUTTER_PX,
  LANE_PADDING_Y,
  PERIOD_LINE_HEIGHT,
  SELECTED_LINE_HEIGHT_PX,
  SELECTED_POINT_RADIUS_PX,
  SELECTION_HALO_PX,
} from '../../../shared/config';
import { scrollBehavior } from '../../../shared/lib/motion';
import { useMeasuredWidthPx } from '../../../shared/lib/viewport';
import { m } from '../../../shared/paraglide/messages.js';
import { POINT_RADIUS } from '../../../shared/types';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BarApproxDots,
  LaneCaption,
  PointApproxDots,
  YearAxis,
  ZebraLayer,
} from '../../../shared/ui';
import type { LifetimeEvent, ProfileEnvironment } from '../model/environment';
import {
  EVENT_ROW_PITCH,
  FALLBACK_WIDTH_PX,
  type HoveredTimelineConnection,
  layoutProfileTimeline,
  layoutProjectedConnection,
  MOMENT_POINT_RADIUS,
  TOP_ROW_PITCH,
} from '../model/timeline-layout';
import styles from './ProfileTimeline.module.css';

export type { HoveredTimelineConnection };

const AXIS_EDGE_INSETS = {
  left: LANE_CAPTION_GUTTER_PX + 4,
  right: 4,
} as const;

interface TimelineTooltip {
  targetKey: string;
  x: number;
  y: number;
  placement: 'above' | 'below';
  title: string;
  dates: string;
  note?: string;
}

interface ProfileTimelineProps {
  env: ProfileEnvironment;
  events: readonly LifetimeEvent[];
  highlightedMomentIndex: number | null;
  highlightedEventId: string | null;
  hoveredConnection: HoveredTimelineConnection | null;
  onHoverMoment: (index: number | null) => void;
  onClickMoment: (index: number) => void;
  onHoverEvent: (eventId: string | null) => void;
  onClickEvent: (event: LifetimeEvent) => void;
  onHeightChange?: (heightPx: number) => void;
}

export function ProfileTimeline({
  env,
  events,
  highlightedMomentIndex,
  highlightedEventId,
  hoveredConnection,
  onHoverMoment,
  onClickMoment,
  onHoverEvent,
  onClickEvent,
  onHeightChange,
}: ProfileTimelineProps) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLElement>(null);
  const bottomLaneRef = useRef<HTMLDivElement>(null);
  const hoveringBottomLaneRef = useRef(false);
  const measuredWidth = useMeasuredWidthPx(containerRef);
  const totalWidth = measuredWidth || FALLBACK_WIDTH_PX;
  const tooltipId = useId();
  const [markTooltip, setMarkTooltip] = useState<TimelineTooltip | null>(null);
  const [isStuck, setIsStuck] = useState(false);

  useEffect(() => {
    if (!markTooltip) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMarkTooltip(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [markTooltip]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          setIsStuck(!entry.isIntersecting && entry.boundingClientRect.top < 0);
        },
        { threshold: 0 },
      );
      observer.observe(sentinel);
    }

    // Also check on scroll/resize so fast jumps or scrollTo calls that skip
    // past the 1px sentinel in a single frame still update stuck state.
    const syncStuck = () => {
      setIsStuck(sentinel.getBoundingClientRect().top < 0);
    };
    window.addEventListener('scroll', syncStuck, { passive: true });
    window.addEventListener('resize', syncStuck, { passive: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', syncStuck);
      window.removeEventListener('resize', syncStuck);
    };
  }, []);

  useLayoutEffect(() => {
    if (!onHeightChange) return;
    const cardEl = containerRef.current;
    if (!cardEl) return;
    const report = () => {
      const h = Math.round(cardEl.getBoundingClientRect().height);
      if (h > 0) onHeightChange(h);
    };
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(report);
    observer.observe(cardEl);
    return () => observer.disconnect();
  }, [onHeightChange]);

  function showTooltipForMark(
    target: SVGGElement,
    fallbackX: number,
    content: Pick<TimelineTooltip, 'targetKey' | 'title' | 'dates' | 'note'>,
  ) {
    const cardEl = containerRef.current;
    if (!cardEl) return;
    const cardRect = cardEl.getBoundingClientRect();
    const markRect = target.getBoundingClientRect();
    const rawX =
      markRect.width > 0
        ? markRect.left + markRect.width / 2 - cardRect.left
        : fallbackX;
    const preferBelow = markRect.top < 96;
    const y = preferBelow
      ? markRect.bottom - cardRect.top + 8
      : markRect.top - cardRect.top - 8;
    setMarkTooltip({
      x: rawX,
      y,
      placement: preferBelow ? 'below' : 'above',
      ...content,
    });
  }

  const {
    xScale,
    domainStart,
    domainEnd,
    birthX,
    deathX,
    subjectMark,
    momentMarks,
    topLaneHeight,
    eventMarks,
    bottomLaneHeight,
    eventsOverflowLeft,
    eventsOverflowRight,
  } = useMemo(
    () => layoutProfileTimeline(env, events, totalWidth),
    [env, events, totalWidth],
  );

  // Track vertical overflow on the World Events lane so the 40px bottom fade
  // mask signals hidden rows below the fold, matching TimelineCanvas.
  // biome-ignore lint/correctness/useExhaustiveDependencies: bottomLaneHeight triggers a re-check when the rendered SVG height changes
  useLayoutEffect(() => {
    const laneEl = bottomLaneRef.current;
    if (!laneEl) return;
    const updateBottomFade = () => {
      laneEl.dataset.hasMoreBelow = String(
        laneEl.scrollTop + laneEl.clientHeight < laneEl.scrollHeight - 1,
      );
    };
    updateBottomFade();
    laneEl.addEventListener('scroll', updateBottomFade, { passive: true });
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(updateBottomFade);
    observer?.observe(laneEl);
    const svg = laneEl.querySelector('svg');
    if (svg) observer?.observe(svg);
    return () => {
      observer?.disconnect();
      laneEl.removeEventListener('scroll', updateBottomFade);
    };
  }, [bottomLaneHeight]);

  // Smoothly scroll the World Events lane when an event is highlighted from
  // the list below and its mark sits outside the lane's vertical scroll window.
  useEffect(() => {
    if (!highlightedEventId || hoveringBottomLaneRef.current) return;
    const laneEl = bottomLaneRef.current;
    if (!laneEl || laneEl.clientHeight <= 0) return;
    const mark = eventMarks.find((m) => m.event.id === highlightedEventId);
    if (!mark) return;

    const rowTop = Math.max(0, mark.markerY - POINT_RADIUS - LANE_PADDING_Y);
    const rowBottom = mark.markerY - POINT_RADIUS + EVENT_ROW_PITCH;
    const viewTop = laneEl.scrollTop;
    const viewBottom = viewTop + laneEl.clientHeight;
    if (rowTop >= viewTop && rowBottom <= viewBottom) return;

    const maxScroll = Math.max(0, laneEl.scrollHeight - laneEl.clientHeight);
    const targetTop = Math.max(
      0,
      Math.min(maxScroll, (rowTop + rowBottom) / 2 - laneEl.clientHeight / 2),
    );
    laneEl.scrollTo?.({
      top: targetTop,
      behavior: scrollBehavior(),
    });
  }, [highlightedEventId, eventMarks]);

  const projectedConn = useMemo(
    () =>
      layoutProjectedConnection(
        hoveredConnection,
        xScale,
        totalWidth,
        subjectMark.lineY,
      ),
    [hoveredConnection, xScale, totalWidth, subjectMark.lineY],
  );

  const offTimelineEvent = useMemo(() => {
    if (!highlightedEventId) return null;
    if (eventMarks.some((m) => m.event.id === highlightedEventId)) return null;
    const ev = events.find((e) => e.id === highlightedEventId);
    if (!ev) return null;
    return {
      ev,
      direction:
        ev.endYear < domainStart ? ('before' as const) : ('after' as const),
    };
  }, [highlightedEventId, eventMarks, events, domainStart]);

  const momentsDimClass = projectedConn
    ? styles.momentsDimmedHeavy
    : hoveredConnection
      ? styles.momentsDimmedSoft
      : styles.momentsGroup;

  const topLaneLabel =
    momentMarks.length > 0
      ? m.profileTimelineMomentsLane()
      : env.subjectType === 'person'
        ? m.peopleHeading()
        : env.categoryLabel;

  return (
    <>
      <div
        ref={sentinelRef}
        className={styles.stickySentinel}
        aria-hidden="true"
      />
      <section
        ref={containerRef}
        className={styles.timelineCard}
        style={
          {
            '--lane-caption-gutter': `${LANE_CAPTION_GUTTER_PX}px`,
          } as CSSProperties
        }
        aria-label={m.profileTimelineAriaLabel({ name: env.subject.name })}
        data-profile-timeline
        data-stuck={isStuck ? 'true' : undefined}
      >
        {/* Clipped background layer for adaptive zebra striping + 1px major seams */}
        <div className={styles.zebraClip} aria-hidden="true">
          <ZebraLayer xScale={xScale} />
        </div>

        {/* Subtle vertical dashed hairlines marking subject start/end bounds */}
        <div
          className={styles.lifeBound}
          style={{ left: birthX }}
          aria-hidden="true"
        />
        {!env.isPoint && (
          <div
            className={styles.lifeBound}
            style={{ left: deathX }}
            aria-hidden="true"
          />
        )}

        {/* 1. Top Lane: Subject span + Key Moments + Hovered Connection projection */}
        <div
          className={styles.topLane}
          data-has-more-left={projectedConn?.extendsLeft ? 'true' : undefined}
          data-has-more-right={projectedConn?.extendsRight ? 'true' : undefined}
        >
          <LaneCaption label={topLaneLabel} />

          <svg
            width={totalWidth}
            height={topLaneHeight}
            className={styles.svg}
            aria-label={topLaneLabel}
          >
            {/* Subject's own lifespan / event bar or dot anchored along row 0 */}
            <g className={styles.subjectMark} data-subject-mark>
              {subjectMark.isPeriod ? (
                <>
                  <line
                    className={styles.subjectHalo}
                    x1={subjectMark.x1}
                    x2={subjectMark.x2}
                    y1={subjectMark.lineY}
                    y2={subjectMark.lineY}
                    strokeWidth={PERIOD_LINE_HEIGHT + 8}
                    strokeLinecap="round"
                  />
                  <line
                    className={styles.subjectLine}
                    x1={subjectMark.x1}
                    x2={subjectMark.x2}
                    y1={subjectMark.lineY}
                    y2={subjectMark.lineY}
                    stroke={env.color}
                    strokeWidth={PERIOD_LINE_HEIGHT + 1}
                    strokeLinecap="round"
                  />
                  <BarApproxDots
                    x1={subjectMark.x1}
                    x2={subjectMark.x2}
                    y={subjectMark.lineY}
                    fill={env.color}
                    approxStart={subjectMark.approxStart}
                    approxEnd={subjectMark.approxEnd}
                    className={styles.subjectApproxDots}
                    scaleClassName={styles.approxScale}
                    capRadius={(PERIOD_LINE_HEIGHT + 1) / 2}
                  />
                  <text
                    className={styles.subjectLabel}
                    x={subjectMark.labelX}
                    y={subjectMark.labelY}
                    textAnchor={subjectMark.labelAnchor}
                    dominantBaseline="hanging"
                  >
                    {env.subject.name}
                  </text>
                </>
              ) : (
                <>
                  <circle
                    className={styles.subjectDotHalo}
                    cx={subjectMark.x1}
                    cy={subjectMark.dotY}
                    r={POINT_RADIUS + 5}
                  />
                  <circle
                    className={styles.subjectDot}
                    cx={subjectMark.x1}
                    cy={subjectMark.dotY}
                    r={POINT_RADIUS + 1}
                    fill={env.color}
                  />
                  <PointApproxDots
                    x={subjectMark.x1}
                    y={subjectMark.dotY}
                    fill={env.color}
                    approximate={
                      subjectMark.approxStart || subjectMark.approxEnd
                    }
                    className={styles.subjectApproxDots}
                    scaleClassName={styles.approxScale}
                  />
                  <text
                    className={styles.subjectLabel}
                    x={subjectMark.labelX}
                    y={subjectMark.dotY}
                    textAnchor={subjectMark.labelAnchor}
                    dominantBaseline="central"
                  >
                    {env.subject.name}
                  </text>
                </>
              )}
            </g>

            <g className={momentsDimClass}>
              {momentMarks.map((item) => {
                const isSelected = highlightedMomentIndex === item.moment.index;
                return (
                  // biome-ignore lint/a11y/useSemanticElements: SVG mark group acts as interactive timeline trigger matching TimelineCanvas
                  <g
                    key={item.moment.index}
                    role="button"
                    tabIndex={0}
                    aria-label={`${item.moment.title} (${item.moment.date})`}
                    aria-describedby={
                      markTooltip?.targetKey === `moment-${item.moment.index}`
                        ? tooltipId
                        : undefined
                    }
                    className={`${styles.markGroup} ${isSelected ? styles.markSelected : ''}`}
                    data-mark-selected={isSelected ? 'true' : undefined}
                    onClick={() => onClickMoment(item.moment.index)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onClickMoment(item.moment.index);
                      }
                    }}
                    onMouseEnter={(e) => {
                      onHoverMoment(item.moment.index);
                      showTooltipForMark(e.currentTarget, item.midX, {
                        targetKey: `moment-${item.moment.index}`,
                        title: item.moment.title,
                        dates: item.moment.ageLabel
                          ? `${item.moment.date} · ${item.moment.ageLabel}`
                          : item.moment.date,
                        note: item.moment.text.replaceAll('**', ''),
                      });
                    }}
                    onMouseLeave={() => {
                      onHoverMoment(null);
                      setMarkTooltip(null);
                    }}
                    onFocus={(e) => {
                      onHoverMoment(item.moment.index);
                      showTooltipForMark(e.currentTarget, item.midX, {
                        targetKey: `moment-${item.moment.index}`,
                        title: item.moment.title,
                        dates: item.moment.ageLabel
                          ? `${item.moment.date} · ${item.moment.ageLabel}`
                          : item.moment.date,
                        note: item.moment.text.replaceAll('**', ''),
                      });
                    }}
                    onBlur={() => {
                      onHoverMoment(null);
                      setMarkTooltip(null);
                    }}
                  >
                    <rect
                      className={styles.hitArea}
                      x={item.hitX}
                      y={item.labelY - 3}
                      width={item.hitWidth}
                      height={TOP_ROW_PITCH}
                    />
                    {item.isPeriod ? (
                      <>
                        <line
                          className={styles.lineHalo}
                          x1={item.x1}
                          x2={item.x2}
                          y1={item.lineY}
                          y2={item.lineY}
                          strokeWidth={
                            SELECTED_LINE_HEIGHT_PX + 2 * SELECTION_HALO_PX
                          }
                          strokeLinecap="round"
                        />
                        <line
                          className={styles.line}
                          x1={item.x1}
                          x2={item.x2}
                          y1={item.lineY}
                          y2={item.lineY}
                          stroke={env.color}
                          strokeWidth={PERIOD_LINE_HEIGHT}
                          strokeLinecap="round"
                        />
                        <BarApproxDots
                          x1={item.x1}
                          x2={item.x2}
                          y={item.lineY}
                          fill={env.color}
                          approxStart={item.approxStart}
                          approxEnd={item.approxEnd}
                          className={styles.approxDots}
                          scaleClassName={styles.approxScale}
                        />
                        <text
                          className={`${styles.label} ${item.labelAnchor === 'end' ? styles.labelEnd : ''}`}
                          x={item.labelX}
                          y={item.labelY}
                          textAnchor={item.labelAnchor}
                          dominantBaseline="hanging"
                        >
                          {item.moment.title}
                        </text>
                      </>
                    ) : (
                      <>
                        <circle
                          className={styles.dotHalo}
                          cx={item.x1}
                          cy={item.dotY}
                          r={SELECTED_POINT_RADIUS_PX + SELECTION_HALO_PX}
                        />
                        <circle
                          className={styles.dot}
                          cx={item.x1}
                          cy={item.dotY}
                          r={MOMENT_POINT_RADIUS}
                          fill={env.color}
                        />
                        <PointApproxDots
                          x={item.x1}
                          y={item.dotY}
                          fill={env.color}
                          approximate={item.approxStart || item.approxEnd}
                          className={styles.approxDots}
                          scaleClassName={styles.approxScale}
                        />
                        <text
                          className={`${styles.label} ${styles.pointLabel} ${item.labelAnchor === 'end' ? styles.labelEnd : ''}`}
                          x={item.labelX}
                          y={item.dotY}
                          textAnchor={item.labelAnchor}
                          dominantBaseline="central"
                        >
                          {item.moment.title}
                        </text>
                      </>
                    )}
                  </g>
                );
              })}
            </g>

            {projectedConn && (
              <g
                className={styles.connectionOverlay}
                data-projected-connection={projectedConn.conn.id}
              >
                <line
                  className={styles.connHalo}
                  x1={projectedConn.x1}
                  x2={projectedConn.x2}
                  y1={projectedConn.lineY}
                  y2={projectedConn.lineY}
                  strokeWidth={SELECTED_LINE_HEIGHT_PX + 2 * SELECTION_HALO_PX}
                  strokeLinecap="round"
                />
                <line
                  className={styles.connLine}
                  x1={projectedConn.x1}
                  x2={projectedConn.x2}
                  y1={projectedConn.lineY}
                  y2={projectedConn.lineY}
                  stroke={projectedConn.conn.color}
                  strokeWidth={SELECTED_LINE_HEIGHT_PX}
                  strokeLinecap="round"
                />
                <BarApproxDots
                  x1={projectedConn.x1}
                  x2={projectedConn.x2}
                  y={projectedConn.lineY}
                  fill={projectedConn.conn.color}
                  approxStart={projectedConn.approxStart}
                  approxEnd={projectedConn.approxEnd}
                  className={styles.subjectApproxDots}
                  capRadius={SELECTED_LINE_HEIGHT_PX / 2}
                />
                <text
                  className={styles.connLabel}
                  x={projectedConn.labelX}
                  y={projectedConn.labelY}
                  dominantBaseline="hanging"
                >
                  {projectedConn.extendsLeft ? '← ' : ''}
                  {projectedConn.conn.name}
                  {projectedConn.extendsRight ? ' →' : ''}
                </text>
              </g>
            )}
          </svg>

          {hoveredConnection &&
            hoveredConnection.relationToLife !== 'during' && (
              <div
                className={`${styles.edgeConnPill} ${hoveredConnection.relationToLife === 'before' ? styles.edgeConnLeft : styles.edgeConnRight}`}
                data-edge-connection={hoveredConnection.id}
              >
                {hoveredConnection.relationToLife === 'before' && (
                  <ArrowLeftIcon size={12} />
                )}
                <span
                  className={styles.edgeConnDot}
                  style={{ background: hoveredConnection.color }}
                />
                <strong>{hoveredConnection.name}</strong>
                <span className={styles.edgeConnSpan}>
                  {hoveredConnection.spanLabel}
                </span>
                {hoveredConnection.relationToLife === 'after' && (
                  <ArrowRightIcon size={12} />
                )}
              </div>
            )}
        </div>

        {/* 2. Middle: Shared YearAxis */}
        <div className={styles.axisWrap}>
          <YearAxis
            xScale={xScale}
            visibleStartYear={domainStart}
            visibleEndYear={domainEnd}
            edgeInsets={AXIS_EDGE_INSETS}
          />
        </div>

        {/* 3. Bottom Lane: World Events */}
        <div className={styles.bottomLaneWrap}>
          <LaneCaption label={m.profileTimelineWorldEventsLane()} />

          <div
            ref={bottomLaneRef}
            className={styles.bottomLane}
            data-profile-events-lane
            data-has-more-left={eventsOverflowLeft ? 'true' : undefined}
            data-has-more-right={eventsOverflowRight ? 'true' : undefined}
            onScroll={() => setMarkTooltip(null)}
          >
            <svg
              width={totalWidth}
              height={bottomLaneHeight}
              className={styles.svg}
              aria-label={m.profileTimelineWorldEventsLane()}
            >
              {eventMarks.map((item) => {
                const isSelected = highlightedEventId === item.event.id;
                return (
                  // biome-ignore lint/a11y/useSemanticElements: SVG mark group acts as interactive timeline trigger matching TimelineCanvas
                  <g
                    key={item.event.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${item.event.name} (${item.event.dateLabel})`}
                    aria-describedby={
                      markTooltip?.targetKey === `event-${item.event.id}`
                        ? tooltipId
                        : undefined
                    }
                    className={`${styles.markGroup} ${isSelected ? styles.markSelected : ''}`}
                    data-mark-selected={isSelected ? 'true' : undefined}
                    onClick={() => onClickEvent(item.event)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onClickEvent(item.event);
                      }
                    }}
                    onMouseEnter={(e) => {
                      hoveringBottomLaneRef.current = true;
                      onHoverEvent(item.event.id);
                      showTooltipForMark(e.currentTarget, item.midX, {
                        targetKey: `event-${item.event.id}`,
                        title: item.event.name,
                        dates: item.event.ageLabel
                          ? `${item.event.dateLabel} · ${item.event.ageLabel}`
                          : item.event.dateLabel,
                        note:
                          item.event.connection?.reason ?? item.event.tagline,
                      });
                    }}
                    onMouseLeave={() => {
                      hoveringBottomLaneRef.current = false;
                      onHoverEvent(null);
                      setMarkTooltip(null);
                    }}
                    onFocus={(e) => {
                      onHoverEvent(item.event.id);
                      showTooltipForMark(e.currentTarget, item.midX, {
                        targetKey: `event-${item.event.id}`,
                        title: item.event.name,
                        dates: item.event.ageLabel
                          ? `${item.event.dateLabel} · ${item.event.ageLabel}`
                          : item.event.dateLabel,
                        note:
                          item.event.connection?.reason ?? item.event.tagline,
                      });
                    }}
                    onBlur={() => {
                      onHoverEvent(null);
                      setMarkTooltip(null);
                    }}
                  >
                    <rect
                      className={styles.hitArea}
                      x={item.hitX}
                      y={item.markerY - POINT_RADIUS - 4}
                      width={item.hitWidth}
                      height={EVENT_ROW_PITCH}
                    />
                    {item.isPeriod ? (
                      <>
                        <line
                          className={styles.lineHalo}
                          x1={item.x1}
                          x2={item.x2}
                          y1={item.markerY}
                          y2={item.markerY}
                          strokeWidth={
                            SELECTED_LINE_HEIGHT_PX + 2 * SELECTION_HALO_PX
                          }
                          strokeLinecap="round"
                        />
                        <line
                          className={styles.line}
                          x1={item.x1}
                          x2={item.x2}
                          y1={item.markerY}
                          y2={item.markerY}
                          stroke={item.event.color}
                          strokeWidth={PERIOD_LINE_HEIGHT}
                          strokeLinecap="round"
                        />
                        <BarApproxDots
                          x1={item.x1}
                          x2={item.x2}
                          y={item.markerY}
                          fill={item.event.color}
                          approxStart={item.approxStart}
                          approxEnd={item.approxEnd}
                          className={styles.approxDots}
                          scaleClassName={styles.approxScale}
                        />
                        <text
                          className={`${styles.label} ${styles.rangeLabel} ${item.labelAnchor === 'end' ? styles.rangeLabelEnd : ''}`}
                          x={item.labelX}
                          y={item.labelY}
                          textAnchor={item.labelAnchor}
                          dominantBaseline="hanging"
                        >
                          {item.event.name}
                        </text>
                      </>
                    ) : (
                      <>
                        <circle
                          className={styles.dotHalo}
                          cx={item.x1}
                          cy={item.markerY}
                          r={SELECTED_POINT_RADIUS_PX + SELECTION_HALO_PX}
                        />
                        <circle
                          className={styles.dot}
                          cx={item.x1}
                          cy={item.markerY}
                          r={POINT_RADIUS}
                          fill={item.event.color}
                        />
                        <PointApproxDots
                          x={item.x1}
                          y={item.markerY}
                          fill={item.event.color}
                          approximate={item.approxStart || item.approxEnd}
                          className={styles.approxDots}
                          scaleClassName={styles.approxScale}
                        />
                        <text
                          className={`${styles.label} ${styles.pointLabel} ${item.labelAnchor === 'end' ? styles.labelEnd : ''}`}
                          x={item.labelX}
                          y={item.markerY}
                          textAnchor={item.labelAnchor}
                          dominantBaseline="central"
                        >
                          {item.event.name}
                        </text>
                      </>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {offTimelineEvent && (
            <div
              className={`${styles.edgeConnPill} ${offTimelineEvent.direction === 'before' ? styles.edgeConnLeft : styles.edgeConnRight}`}
              data-edge-event={offTimelineEvent.ev.id}
            >
              {offTimelineEvent.direction === 'before' && (
                <ArrowLeftIcon size={12} />
              )}
              <span
                className={styles.edgeConnDot}
                style={{ background: offTimelineEvent.ev.color }}
              />
              <strong>{offTimelineEvent.ev.name}</strong>
              <span className={styles.edgeConnSpan}>
                {offTimelineEvent.ev.dateLabel}
              </span>
              {offTimelineEvent.direction === 'after' && (
                <ArrowRightIcon size={12} />
              )}
            </div>
          )}
        </div>

        {/* Tooltip anchored directly to the hovered mark */}
        {markTooltip &&
          (() => {
            const halfTooltip = Math.min(140, Math.max(0, totalWidth / 2 - 8));
            const clampedX = Math.max(
              halfTooltip,
              Math.min(totalWidth - halfTooltip, markTooltip.x),
            );
            return (
              <div
                id={tooltipId}
                className={`${styles.tooltip} ${markTooltip.placement === 'above' ? styles.tooltipAbove : styles.tooltipBelow}`}
                role="tooltip"
                style={{
                  left: clampedX,
                  top: markTooltip.y,
                }}
              >
                <div className={styles.tooltipTitle}>{markTooltip.title}</div>
                <div className={styles.tooltipDate}>{markTooltip.dates}</div>
                {markTooltip.note && (
                  <div className={styles.tooltipNote}>{markTooltip.note}</div>
                )}
              </div>
            );
          })()}
      </section>
    </>
  );
}
