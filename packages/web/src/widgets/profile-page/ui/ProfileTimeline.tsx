import * as d3 from 'd3';
import {
  type CSSProperties,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  LANE_CAPTION_GUTTER_PX,
  PERIOD_LINE_HEIGHT,
  SELECTED_LINE_HEIGHT_PX,
  SELECTED_POINT_RADIUS_PX,
  SELECTION_HALO_PX,
} from '../../../shared/config';
import { prefersReducedMotion } from '../../../shared/lib/motion';
import { m } from '../../../shared/paraglide/messages.js';
import {
  estimateLabelWidthPx,
  POINT_LABEL_OFFSET_PX,
  POINT_RADIUS,
} from '../../../shared/types';
import { YearAxis, ZebraLayer } from '../../../shared/ui';
import type {
  LifetimeEvent,
  ParsedKeyMoment,
  PersonEnvironment,
} from '../model/environment';
import styles from './ProfileTimeline.module.css';

const MOMENT_POINT_RADIUS = 4;
const LABEL_TEXT_HEIGHT_PX = 13;
const PERSON_LABEL_GAP = 2;
const MILESTONES_MARKER_LABEL_GAP = 4;
const ROW_GAP = 7;
const LANE_PADDING_Y = 10;
const HORIZONTAL_COLLISION_GAP_PX = 14;
const FALLBACK_WIDTH_PX = 1100;

const TOP_ROW_PITCH =
  LABEL_TEXT_HEIGHT_PX + PERSON_LABEL_GAP + PERIOD_LINE_HEIGHT + ROW_GAP;
const EVENT_ROW_PITCH =
  POINT_RADIUS +
  MILESTONES_MARKER_LABEL_GAP +
  LABEL_TEXT_HEIGHT_PX +
  ROW_GAP +
  POINT_RADIUS;

export interface HoveredTimelineConnection {
  kind: 'person';
  id: string;
  name: string;
  color: string;
  startYear: number | null;
  endYear: number | null;
  spanLabel: string;
  overlapLabel?: string;
  relationToLife: 'before' | 'during' | 'after';
  reason?: string;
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
  env: PersonEnvironment;
  events: readonly LifetimeEvent[];
  highlightedMomentIndex: number | null;
  highlightedEventId: string | null;
  hoveredConnection: HoveredTimelineConnection | null;
  onHoverMoment: (index: number | null) => void;
  onClickMoment: (index: number) => void;
  onHoverEvent: (eventId: string | null) => void;
  onClickEvent: (event: LifetimeEvent) => void;
}

interface MomentMarkLayout {
  moment: ParsedKeyMoment;
  isPeriod: boolean;
  x1: number;
  x2: number;
  labelX: number;
  labelAnchor: 'start' | 'end';
  row: number;
  labelY: number;
  lineY: number;
  dotY: number;
  hitX: number;
  hitWidth: number;
  midX: number;
}

interface EventMarkLayout {
  event: LifetimeEvent;
  isPeriod: boolean;
  x1: number;
  x2: number;
  labelX: number;
  labelAnchor: 'start' | 'end';
  row: number;
  markerY: number;
  labelY: number;
  hitX: number;
  hitWidth: number;
  midX: number;
}

function packIntervalIntoRows(
  rows: Array<Array<{ start: number; end: number }>>,
  start: number,
  end: number,
): number {
  for (let r = 0; r < rows.length; r++) {
    const intervals = rows[r];
    if (!intervals) continue;
    const collides = intervals.some(
      (existing) =>
        start < existing.end + HORIZONTAL_COLLISION_GAP_PX &&
        end + HORIZONTAL_COLLISION_GAP_PX > existing.start,
    );
    if (!collides) {
      intervals.push({ start, end });
      return r;
    }
  }
  rows.push([{ start, end }]);
  return rows.length - 1;
}

function useContainerWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.clientWidth > 0) setWidth(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    let frame = 0;
    let latest: number | undefined;
    const observer = new ResizeObserver((entries) => {
      latest = entries[0]?.contentRect.width;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (latest && latest > 0) setWidth(latest);
      });
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ref]);
  return width || FALLBACK_WIDTH_PX;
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
  const totalWidth = useContainerWidth(containerRef);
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

  // Domain fitted to subject's timeline window with generous horizontal padding
  // clearing the left laneCaption gutter and edge fades.
  const { xScale, domainStart, domainEnd, birthX, deathX } = useMemo(() => {
    const span = Math.max(10, env.timelineEndYear - env.timelineStartYear);
    const padLeft = Math.max(4, Math.round(span * 0.14));
    const padRight = Math.max(4, Math.round(span * 0.12));
    const dStart = env.timelineStartYear - padLeft;
    const dEnd = env.timelineEndYear + padRight;
    const scale = d3
      .scaleLinear()
      .domain([dStart, dEnd])
      .range([0, totalWidth]);
    return {
      xScale: scale,
      domainStart: dStart,
      domainEnd: dEnd,
      birthX: scale(env.birthYear),
      deathX: scale(env.deathYear),
    };
  }, [
    env.timelineStartYear,
    env.timelineEndYear,
    env.birthYear,
    env.deathYear,
    totalWidth,
  ]);

  // Subject mark sits at row 0 (nearest the YearAxis); Key Moments pack into
  // rows 1..N above it so the subject's own lifespan/event span is always visible.
  const { subjectMark, momentMarks, topLaneHeight } = useMemo(() => {
    const dated = env.keyMoments.filter((km) => {
      if (km.startYear === null) return false;
      const eYear = km.endYear ?? km.startYear;
      return eYear >= domainStart && km.startYear <= domainEnd;
    });
    const rows: Array<Array<{ start: number; end: number }>> = [];
    const draft: Array<{
      moment: ParsedKeyMoment;
      isPeriod: boolean;
      x1: number;
      x2: number;
      labelX: number;
      labelAnchor: 'start' | 'end';
      row: number;
      hitX: number;
      hitWidth: number;
      midX: number;
    }> = [];

    const rightEdge = totalWidth - 14;
    const leftEdge = LANE_CAPTION_GUTTER_PX + 10;

    for (const moment of dated) {
      const sYear = moment.startYear ?? env.birthYear;
      const eYear = moment.endYear ?? sYear;
      const rawX1 = xScale(sYear);
      const rawX2 = xScale(eYear);
      const isPeriod = moment.isSpan && rawX2 - rawX1 >= 6;
      const x1 = Math.max(leftEdge, Math.min(rightEdge, rawX1));
      const x2 = isPeriod ? Math.max(x1 + 6, Math.min(rightEdge, rawX2)) : x1;
      const labelW = estimateLabelWidthPx(moment.title) + 8;

      let labelX: number;
      let labelAnchor: 'start' | 'end';
      let occStart: number;
      let occEnd: number;

      if (isPeriod) {
        if (x1 + labelW <= rightEdge) {
          labelX = x1;
          labelAnchor = 'start';
          occStart = x1;
          occEnd = Math.max(x2, x1 + labelW);
        } else if (x2 - labelW >= leftEdge) {
          labelX = x2;
          labelAnchor = 'end';
          occStart = Math.min(x1, x2 - labelW);
          occEnd = x2;
        } else {
          labelX = leftEdge;
          labelAnchor = 'start';
          occStart = leftEdge;
          occEnd = Math.max(x2, leftEdge + labelW);
        }
      } else if (x1 + POINT_LABEL_OFFSET_PX + labelW <= rightEdge) {
        labelX = x1 + POINT_LABEL_OFFSET_PX;
        labelAnchor = 'start';
        occStart = x1 - MOMENT_POINT_RADIUS;
        occEnd = labelX + labelW;
      } else if (x1 - POINT_LABEL_OFFSET_PX - labelW >= leftEdge) {
        labelX = x1 - POINT_LABEL_OFFSET_PX;
        labelAnchor = 'end';
        occStart = labelX - labelW;
        occEnd = x1 + MOMENT_POINT_RADIUS;
      } else {
        labelX = leftEdge;
        labelAnchor = 'start';
        occStart = leftEdge;
        occEnd = Math.max(x1 + MOMENT_POINT_RADIUS, leftEdge + labelW);
      }

      const row = packIntervalIntoRows(rows, occStart, occEnd) + 1;
      draft.push({
        moment,
        isPeriod,
        x1,
        x2,
        labelX,
        labelAnchor,
        row,
        hitX: Math.max(leftEdge, occStart - 4),
        hitWidth: Math.max(24, occEnd - occStart + 8),
        midX: isPeriod ? (x1 + x2) / 2 : x1,
      });
    }

    const rowCount = Math.max(2, rows.length + 1);
    const height = LANE_PADDING_Y * 2 + rowCount * TOP_ROW_PITCH;
    const positioned: MomentMarkLayout[] = draft.map((d) => {
      const labelY = LANE_PADDING_Y + (rowCount - 1 - d.row) * TOP_ROW_PITCH;
      const lineY =
        labelY +
        LABEL_TEXT_HEIGHT_PX +
        PERSON_LABEL_GAP +
        PERIOD_LINE_HEIGHT / 2;
      const dotY = labelY + LABEL_TEXT_HEIGHT_PX / 2;
      return { ...d, labelY, lineY, dotY };
    });

    // Position the subject's own mark at row 0 (closest to the YearAxis).
    const subjIsPeriod = !env.isPoint && deathX - birthX >= 6;
    const subjX1 = Math.max(leftEdge, Math.min(rightEdge, birthX));
    const subjX2 = subjIsPeriod
      ? Math.max(subjX1 + 6, Math.min(rightEdge, deathX))
      : subjX1;
    const subjLabelW = estimateLabelWidthPx(env.subject.name) + 12;
    let subjLabelX: number;
    let subjLabelAnchor: 'start' | 'end';
    if (subjIsPeriod) {
      if (subjX1 + subjLabelW <= rightEdge) {
        subjLabelX = subjX1;
        subjLabelAnchor = 'start';
      } else {
        subjLabelX = subjX2;
        subjLabelAnchor = 'end';
      }
    } else if (subjX1 + POINT_LABEL_OFFSET_PX + subjLabelW <= rightEdge) {
      subjLabelX = subjX1 + POINT_LABEL_OFFSET_PX;
      subjLabelAnchor = 'start';
    } else {
      subjLabelX = subjX1 - POINT_LABEL_OFFSET_PX;
      subjLabelAnchor = 'end';
    }
    const subjLabelY = LANE_PADDING_Y + (rowCount - 1) * TOP_ROW_PITCH;
    const subjLineY =
      subjLabelY +
      LABEL_TEXT_HEIGHT_PX +
      PERSON_LABEL_GAP +
      PERIOD_LINE_HEIGHT / 2;
    const subjDotY = subjLabelY + LABEL_TEXT_HEIGHT_PX / 2;

    return {
      subjectMark: {
        isPeriod: subjIsPeriod,
        x1: subjX1,
        x2: subjX2,
        labelX: subjLabelX,
        labelAnchor: subjLabelAnchor,
        labelY: subjLabelY,
        lineY: subjLineY,
        dotY: subjDotY,
      },
      momentMarks: positioned,
      topLaneHeight: height,
    };
  }, [
    env.keyMoments,
    env.birthYear,
    env.isPoint,
    env.subject.name,
    domainStart,
    domainEnd,
    birthX,
    deathX,
    xScale,
    totalWidth,
  ]);

  // Pack World Events below the axis (row 0 nearest the axis, stacking downward,
  // prioritizing higher relevanceScore so the most important events sit closest to the axis).
  // Events extending past the left/right bounds bleed into the edge fade ("fog"),
  // matching the main timeline's overflow treatment.
  const {
    eventMarks,
    bottomLaneHeight,
    eventsOverflowLeft,
    eventsOverflowRight,
  } = useMemo(() => {
    const prioritized = [...events].sort(
      (a, b) =>
        b.relevanceScore - a.relevanceScore || a.startYear - b.startYear,
    );
    const rows: Array<Array<{ start: number; end: number }>> = [];
    const positioned: EventMarkLayout[] = [];
    let overflowLeft = false;
    let overflowRight = false;

    const rightEdge = totalWidth - 14;
    const leftEdge = LANE_CAPTION_GUTTER_PX + 10;

    for (const event of prioritized) {
      const rawX1 = xScale(event.startYear);
      const rawX2 = xScale(event.endYear);
      const isPeriod = !event.isPoint && rawX2 - rawX1 >= 6;
      const clipsLeft = isPeriod && rawX1 < leftEdge;
      const clipsRight = isPeriod && rawX2 > rightEdge;
      if (clipsLeft) overflowLeft = true;
      if (clipsRight) overflowRight = true;

      // Let overflowing period bars bleed into the lane fade mask without entering the caption gutter.
      const x1 = clipsLeft
        ? LANE_CAPTION_GUTTER_PX
        : Math.max(leftEdge, Math.min(rightEdge, rawX1));
      const x2 = isPeriod
        ? clipsRight
          ? totalWidth
          : Math.max(x1 + 6, Math.min(rightEdge, rawX2))
        : x1;
      const visibleX1 = Math.max(leftEdge + (clipsLeft ? 10 : 0), x1);
      const visibleX2 = Math.min(rightEdge, x2);
      const labelW = estimateLabelWidthPx(event.name) + 8;

      let labelX: number;
      let labelAnchor: 'start' | 'end';
      let occStart: number;
      let occEnd: number;

      if (isPeriod) {
        if (visibleX1 + labelW <= rightEdge) {
          labelX = visibleX1;
          labelAnchor = 'start';
          occStart = Math.max(leftEdge, x1);
          occEnd = Math.max(visibleX2, visibleX1 + labelW);
        } else if (visibleX2 - labelW >= leftEdge) {
          labelX = visibleX2;
          labelAnchor = 'end';
          occStart = Math.min(Math.max(leftEdge, x1), visibleX2 - labelW);
          occEnd = visibleX2;
        } else {
          labelX = leftEdge;
          labelAnchor = 'start';
          occStart = leftEdge;
          occEnd = Math.max(visibleX2, leftEdge + labelW);
        }
      } else if (x1 + POINT_LABEL_OFFSET_PX + labelW <= rightEdge) {
        labelX = x1 + POINT_LABEL_OFFSET_PX;
        labelAnchor = 'start';
        occStart = x1 - POINT_RADIUS;
        occEnd = labelX + labelW;
      } else if (x1 - POINT_LABEL_OFFSET_PX - labelW >= leftEdge) {
        labelX = x1 - POINT_LABEL_OFFSET_PX;
        labelAnchor = 'end';
        occStart = labelX - labelW;
        occEnd = x1 + POINT_RADIUS;
      } else {
        labelX = leftEdge;
        labelAnchor = 'start';
        occStart = leftEdge;
        occEnd = Math.max(x1 + POINT_RADIUS, leftEdge + labelW);
      }

      const row = packIntervalIntoRows(rows, occStart, occEnd);
      const markerY = LANE_PADDING_Y + POINT_RADIUS + row * EVENT_ROW_PITCH;
      const labelY =
        markerY + PERIOD_LINE_HEIGHT / 2 + MILESTONES_MARKER_LABEL_GAP;
      positioned.push({
        event,
        isPeriod,
        x1,
        x2,
        labelX,
        labelAnchor,
        row,
        markerY,
        labelY,
        hitX: Math.max(leftEdge, occStart - 4),
        hitWidth: Math.max(24, occEnd - occStart + 8),
        midX: isPeriod ? (visibleX1 + visibleX2) / 2 : x1,
      });
    }

    const rowCount = Math.max(1, rows.length);
    const height = LANE_PADDING_Y * 2 + rowCount * EVENT_ROW_PITCH;
    return {
      eventMarks: positioned,
      bottomLaneHeight: height,
      eventsOverflowLeft: overflowLeft,
      eventsOverflowRight: overflowRight,
    };
  }, [events, xScale, totalWidth]);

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
      behavior: prefersReducedMotion() ? 'instant' : 'smooth',
    });
  }, [highlightedEventId, eventMarks]);

  // Projected PeopleLane-style bar for hovered contemporary connection,
  // drawn directly above the subject mark so lifespans can be compared visually.
  const projectedConn = useMemo(() => {
    if (
      hoveredConnection?.relationToLife !== 'during' ||
      hoveredConnection.startYear === null
    ) {
      return null;
    }
    const leftEdge = LANE_CAPTION_GUTTER_PX + 10;
    const rightEdge = totalWidth - 14;
    const rawX1 = xScale(hoveredConnection.startYear);
    const rawX2 = xScale(
      hoveredConnection.endYear ?? hoveredConnection.startYear,
    );
    const extendsLeft = rawX1 < leftEdge;
    const extendsRight = rawX2 > rightEdge;
    const x1 = extendsLeft
      ? LANE_CAPTION_GUTTER_PX
      : Math.max(leftEdge, Math.min(rightEdge - 8, rawX1));
    const x2 = extendsRight
      ? totalWidth
      : Math.max(x1 + 8, Math.min(rightEdge, rawX2));
    const lineY = Math.max(
      LANE_PADDING_Y +
        LABEL_TEXT_HEIGHT_PX +
        PERSON_LABEL_GAP +
        PERIOD_LINE_HEIGHT / 2,
      subjectMark.lineY - TOP_ROW_PITCH,
    );
    const labelY = lineY - PERIOD_LINE_HEIGHT / 2 - PERSON_LABEL_GAP - 14;
    const labelW = estimateLabelWidthPx(hoveredConnection.name) + 12;
    const labelX = Math.min(Math.max(x1, leftEdge + 12), rightEdge - labelW);
    return {
      x1,
      x2,
      lineY,
      labelX: Math.max(leftEdge + 4, labelX),
      labelY,
      extendsLeft,
      extendsRight,
      conn: hoveredConnection,
    };
  }, [hoveredConnection, xScale, totalWidth, subjectMark.lineY]);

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
