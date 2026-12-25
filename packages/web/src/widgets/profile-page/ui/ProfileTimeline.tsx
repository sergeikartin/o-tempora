import {
  type CSSProperties,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  APPROX_BAR_DOTS,
  APPROX_POINT_DOTS,
  LANE_CAPTION_GUTTER_PX,
  PERIOD_LINE_HEIGHT,
  SELECTED_LINE_HEIGHT_PX,
  SELECTED_POINT_RADIUS_PX,
  SELECTION_HALO_PX,
} from '../../../shared/config';
import { scrollBehavior } from '../../../shared/lib/motion';
import { useMeasuredWidthPx } from '../../../shared/lib/viewport';
import { m } from '../../../shared/paraglide/messages.js';
import { POINT_RADIUS } from '../../../shared/types';
import { YearAxis, ZebraLayer } from '../../../shared/ui';
import type { LifetimeEvent, ProfileEnvironment } from '../model/environment';
import {
  EVENT_ROW_PITCH,
  FALLBACK_WIDTH_PX,
  type HoveredTimelineConnection,
  LANE_PADDING_Y,
  layoutProfileTimeline,
  layoutProjectedConnection,
  MOMENT_POINT_RADIUS,
  TOP_ROW_PITCH,
} from '../model/timeline-layout';
import styles from './ProfileTimeline.module.css';

export type { HoveredTimelineConnection };

function renderBarApproxDots(
  x1: number,
  x2: number,
  y: number,
  fill: string,
  approxStart: boolean,
  approxEnd: boolean,
  className: string | undefined,
  capRadius = PERIOD_LINE_HEIGHT / 2,
) {
  if (!approxStart && !approxEnd) return null;
  return (
    <g className={className}>
      {approxStart && (
        <g transform={`translate(${x1}, ${y})`}>
          <g className={styles.approxScale}>
            {APPROX_BAR_DOTS.map((dot) => (
              <circle
                key={`s-${dot.dx}`}
                cx={-(capRadius + dot.dx)}
                cy={0}
                r={dot.r}
                fill={fill}
                opacity={dot.opacity}
              />
            ))}
          </g>
        </g>
      )}
      {approxEnd && (
        <g transform={`translate(${x2}, ${y})`}>
          <g className={styles.approxScale}>
            {APPROX_BAR_DOTS.map((dot) => (
              <circle
                key={`e-${dot.dx}`}
                cx={capRadius + dot.dx}
                cy={0}
                r={dot.r}
                fill={fill}
                opacity={dot.opacity}
              />
            ))}
          </g>
        </g>
      )}
    </g>
  );
}

function renderPointApproxDots(
  x: number,
  y: number,
  fill: string,
  approximate: boolean,
  className: string | undefined,
) {
  if (!approximate) return null;
  return (
    <g className={className}>
      <g transform={`translate(${x}, ${y})`}>
        <g className={styles.approxScale}>
          {APPROX_POINT_DOTS.map((dot) => (
            <circle
              key={`l-${dot.dx}`}
              cx={-dot.dx}
              cy={0}
              r={dot.r}
              fill={fill}
              opacity={dot.opacity}
            />
          ))}
          {APPROX_POINT_DOTS.map((dot) => (
            <circle
              key={`r-${dot.dx}`}
              cx={dot.dx}
              cy={0}
              r={dot.r}
              fill={fill}
              opacity={dot.opacity}
            />
          ))}
        </g>
      </g>
    </g>
  );
}

interface TimelineTooltip {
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
}: ProfileTimelineProps) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLElement>(null);
  const bottomLaneRef = useRef<HTMLDivElement>(null);
  const hoveringBottomLaneRef = useRef(false);
  const measuredWidth = useMeasuredWidthPx(containerRef);
  const totalWidth = measuredWidth || FALLBACK_WIDTH_PX;
  const [markTooltip, setMarkTooltip] = useState<TimelineTooltip | null>(null);
  const [isStuck, setIsStuck] = useState(false);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsStuck(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  function showTooltipForMark(
    target: SVGGElement,
    fallbackX: number,
    content: Pick<TimelineTooltip, 'title' | 'dates' | 'note'>,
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

  const momentsDimClass = projectedConn
    ? styles.momentsDimmedHeavy
    : hoveredConnection
      ? styles.momentsDimmedSoft
      : styles.momentsGroup;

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
        {/* Clipped background layer for shared 25-year zebra striping + 1px century seams */}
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
          <div className={styles.laneCaption} aria-hidden="true">
            <span className={styles.laneCaptionText}>
              {m.profileTimelineMomentsLane()}
            </span>
          </div>

          <svg
            width={totalWidth}
            height={topLaneHeight}
            className={styles.svg}
            aria-label={m.profileTimelineMomentsLane()}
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
                  {renderBarApproxDots(
                    subjectMark.x1,
                    subjectMark.x2,
                    subjectMark.lineY,
                    env.color,
                    subjectMark.approxStart,
                    subjectMark.approxEnd,
                    styles.subjectApproxDots,
                    (PERIOD_LINE_HEIGHT + 1) / 2,
                  )}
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
                  {renderPointApproxDots(
                    subjectMark.x1,
                    subjectMark.dotY,
                    env.color,
                    subjectMark.approxStart,
                    styles.subjectApproxDots,
                  )}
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
                    className={`${styles.markGroup} ${isSelected ? styles.markSelected : ''}`}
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
                    onFocus={() => onHoverMoment(item.moment.index)}
                    onBlur={() => onHoverMoment(null)}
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
                {projectedConn.extendsLeft && (
                  <text
                    className={styles.edgeArrow}
                    x={LANE_CAPTION_GUTTER_PX + 4}
                    y={projectedConn.lineY}
                    dominantBaseline="central"
                  >
                    ←
                  </text>
                )}
                {projectedConn.extendsRight && (
                  <text
                    className={styles.edgeArrow}
                    x={totalWidth - 4}
                    y={projectedConn.lineY}
                    textAnchor="end"
                    dominantBaseline="central"
                  >
                    →
                  </text>
                )}
                <text
                  className={styles.connLabel}
                  x={projectedConn.labelX}
                  y={projectedConn.labelY}
                  dominantBaseline="hanging"
                >
                  {projectedConn.conn.name}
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
                  <span aria-hidden="true">←</span>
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
                  <span aria-hidden="true">→</span>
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
          />
        </div>

        {/* 3. Bottom Lane: World Events */}
        <div className={styles.bottomLaneWrap}>
          <div className={styles.laneCaption} aria-hidden="true">
            <span className={styles.laneCaptionText}>
              {m.profileTimelineWorldEventsLane()}
            </span>
          </div>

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
                    className={`${styles.markGroup} ${isSelected ? styles.markSelected : ''}`}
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
                    onFocus={() => onHoverEvent(item.event.id)}
                    onBlur={() => onHoverEvent(null)}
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
                        {renderBarApproxDots(
                          item.x1,
                          item.x2,
                          item.markerY,
                          item.event.color,
                          item.approxStart,
                          item.approxEnd,
                          styles.approxDots,
                        )}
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
                        {renderPointApproxDots(
                          item.x1,
                          item.markerY,
                          item.event.color,
                          item.approxStart,
                          styles.approxDots,
                        )}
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
        </div>

        {/* Tooltip anchored directly to the hovered mark */}
        {markTooltip && (
          <div
            className={`${styles.tooltip} ${markTooltip.placement === 'above' ? styles.tooltipAbove : styles.tooltipBelow}`}
            role="tooltip"
            style={{
              left: Math.max(140, Math.min(totalWidth - 140, markTooltip.x)),
              top: markTooltip.y,
            }}
          >
            <div className={styles.tooltipTitle}>{markTooltip.title}</div>
            <div className={styles.tooltipDate}>{markTooltip.dates}</div>
            {markTooltip.note && (
              <div className={styles.tooltipNote}>{markTooltip.note}</div>
            )}
          </div>
        )}
      </section>
    </>
  );
}
