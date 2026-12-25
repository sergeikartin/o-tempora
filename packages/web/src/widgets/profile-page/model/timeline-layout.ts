import * as d3 from 'd3';
import {
  LANE_CAPTION_GUTTER_PX,
  PERIOD_LINE_HEIGHT,
} from '../../../shared/config';
import {
  APPROX_BAR_TAIL_PX,
  APPROX_POINT_LABEL_OFFSET_PX,
  APPROX_POINT_TAIL_PX,
  estimateLabelWidthPx,
  POINT_LABEL_OFFSET_PX,
  POINT_RADIUS,
} from '../../../shared/types';
import type {
  LifetimeEvent,
  ParsedKeyMoment,
  ProfileEnvironment,
} from './environment';

export const MOMENT_POINT_RADIUS = 4;
export const LABEL_TEXT_HEIGHT_PX = 13;
export const PERSON_LABEL_GAP = 2;
export const MILESTONES_MARKER_LABEL_GAP = 4;
export const ROW_GAP = 7;
export const LANE_PADDING_Y = 10;
export const HORIZONTAL_COLLISION_GAP_PX = 14;
export const FALLBACK_WIDTH_PX = 1100;

export const TOP_ROW_PITCH =
  LABEL_TEXT_HEIGHT_PX + PERSON_LABEL_GAP + PERIOD_LINE_HEIGHT + ROW_GAP;
export const EVENT_ROW_PITCH =
  POINT_RADIUS +
  MILESTONES_MARKER_LABEL_GAP +
  LABEL_TEXT_HEIGHT_PX +
  ROW_GAP +
  POINT_RADIUS;

const LEFT_EDGE_PADDING_PX = 10;
const RIGHT_EDGE_PADDING_PX = 14;
const MIN_PERIOD_BAR_PX = 6;
const OVERFLOW_LABEL_INSET_PX = 10;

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

export interface HorizontalMarkInput {
  rawX1: number;
  rawX2: number;
  allowPeriod: boolean;
  labelWidth: number;
  pointRadius: number;
  leftEdge: number;
  rightEdge: number;
  totalWidth: number;
  allowOverflowBleed?: boolean;
  startApproximate?: true;
  endApproximate?: true;
}

export interface HorizontalMarkPlacement {
  isPeriod: boolean;
  clipsLeft: boolean;
  clipsRight: boolean;
  x1: number;
  x2: number;
  labelX: number;
  labelAnchor: 'start' | 'end';
  occStart: number;
  occEnd: number;
  hitX: number;
  hitWidth: number;
  midX: number;
}

export interface SubjectMarkLayout {
  isPeriod: boolean;
  x1: number;
  x2: number;
  approxStart: boolean;
  approxEnd: boolean;
  labelX: number;
  labelAnchor: 'start' | 'end';
  labelY: number;
  lineY: number;
  dotY: number;
}

export interface MomentMarkLayout {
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

export interface EventMarkLayout {
  event: LifetimeEvent;
  isPeriod: boolean;
  x1: number;
  x2: number;
  approxStart: boolean;
  approxEnd: boolean;
  labelX: number;
  labelAnchor: 'start' | 'end';
  row: number;
  markerY: number;
  labelY: number;
  hitX: number;
  hitWidth: number;
  midX: number;
}

export interface ProfileTimelineLayout {
  xScale: d3.ScaleLinear<number, number>;
  domainStart: number;
  domainEnd: number;
  birthX: number;
  deathX: number;
  subjectMark: SubjectMarkLayout;
  momentMarks: MomentMarkLayout[];
  topLaneHeight: number;
  eventMarks: EventMarkLayout[];
  bottomLaneHeight: number;
  eventsOverflowLeft: boolean;
  eventsOverflowRight: boolean;
}

export interface ProjectedConnectionLayout {
  x1: number;
  x2: number;
  lineY: number;
  labelX: number;
  labelY: number;
  extendsLeft: boolean;
  extendsRight: boolean;
  conn: HoveredTimelineConnection;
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

// Single horizontal placement rule shared by the subject mark, Key Moments,
// and World Events: clamps/bleeds bars, flips labels when they would overflow
// the right edge, and falls back to the left edge when narrow.
export function placeHorizontalMark({
  rawX1,
  rawX2,
  allowPeriod,
  labelWidth,
  pointRadius,
  leftEdge,
  rightEdge,
  totalWidth,
  allowOverflowBleed = false,
  startApproximate,
  endApproximate,
}: HorizontalMarkInput): HorizontalMarkPlacement {
  const isPeriod = allowPeriod && rawX2 - rawX1 >= MIN_PERIOD_BAR_PX;
  const clipsLeft = allowOverflowBleed && isPeriod && rawX1 < leftEdge;
  const clipsRight = allowOverflowBleed && isPeriod && rawX2 > rightEdge;

  // Overflowing period bars bleed into the lane fade mask without entering the
  // left caption gutter.
  const x1 = clipsLeft
    ? LANE_CAPTION_GUTTER_PX
    : Math.max(leftEdge, Math.min(rightEdge, rawX1));
  const x2 = isPeriod
    ? clipsRight
      ? totalWidth
      : Math.max(x1 + MIN_PERIOD_BAR_PX, Math.min(rightEdge, rawX2))
    : x1;
  const visibleX1 = clipsLeft ? leftEdge + OVERFLOW_LABEL_INSET_PX : x1;
  const visibleX2 = clipsRight ? rightEdge : Math.min(rightEdge, x2);

  const barStartTail = startApproximate && !clipsLeft ? APPROX_BAR_TAIL_PX : 0;
  const barEndTail = endApproximate && !clipsRight ? APPROX_BAR_TAIL_PX : 0;
  const pointExtent = startApproximate ? APPROX_POINT_TAIL_PX : pointRadius;
  const pointLabelOffset = startApproximate
    ? APPROX_POINT_LABEL_OFFSET_PX
    : POINT_LABEL_OFFSET_PX;

  let labelX: number;
  let labelAnchor: 'start' | 'end';
  let occStart: number;
  let occEnd: number;

  if (isPeriod) {
    if (visibleX1 + labelWidth <= rightEdge) {
      labelX = visibleX1;
      labelAnchor = 'start';
      occStart = Math.max(leftEdge, x1 - barStartTail);
      occEnd = Math.max(visibleX2 + barEndTail, visibleX1 + labelWidth);
    } else if (visibleX2 - labelWidth >= leftEdge) {
      labelX = visibleX2;
      labelAnchor = 'end';
      occStart = Math.min(
        Math.max(leftEdge, x1 - barStartTail),
        visibleX2 - labelWidth,
      );
      occEnd = visibleX2 + barEndTail;
    } else {
      labelX = leftEdge;
      labelAnchor = 'start';
      occStart = leftEdge;
      occEnd = Math.max(visibleX2 + barEndTail, leftEdge + labelWidth);
    }
  } else if (x1 + pointLabelOffset + labelWidth <= rightEdge) {
    labelX = x1 + pointLabelOffset;
    labelAnchor = 'start';
    occStart = x1 - pointExtent;
    occEnd = labelX + labelWidth;
  } else if (x1 - pointLabelOffset - labelWidth >= leftEdge) {
    labelX = x1 - pointLabelOffset;
    labelAnchor = 'end';
    occStart = labelX - labelWidth;
    occEnd = x1 + pointExtent;
  } else {
    labelX = leftEdge;
    labelAnchor = 'start';
    occStart = leftEdge;
    occEnd = Math.max(x1 + pointExtent, leftEdge + labelWidth);
  }

  return {
    isPeriod,
    clipsLeft,
    clipsRight,
    x1,
    x2,
    labelX,
    labelAnchor,
    occStart,
    occEnd,
    hitX: Math.max(leftEdge, occStart - 4),
    hitWidth: Math.max(24, occEnd - occStart + 8),
    midX: isPeriod ? (visibleX1 + visibleX2) / 2 : x1,
  };
}

export function layoutProfileTimeline(
  env: ProfileEnvironment,
  events: readonly LifetimeEvent[],
  totalWidth: number,
): ProfileTimelineLayout {
  const span = Math.max(10, env.timelineEndYear - env.timelineStartYear);
  const padLeft = Math.max(4, Math.round(span * 0.14));
  const padRight = Math.max(4, Math.round(span * 0.12));
  const domainStart = env.timelineStartYear - padLeft;
  const domainEnd = env.timelineEndYear + padRight;
  const xScale = d3
    .scaleLinear()
    .domain([domainStart, domainEnd])
    .range([0, totalWidth]);
  const birthX = xScale(env.birthYear);
  const deathX = xScale(env.deathYear);

  const leftEdge = LANE_CAPTION_GUTTER_PX + LEFT_EDGE_PADDING_PX;
  const rightEdge = totalWidth - RIGHT_EDGE_PADDING_PX;

  // Subject mark sits at row 0 (nearest the YearAxis); Key Moments pack into
  // rows 1..N above it so the subject's own lifespan/event span is always visible.
  const datedMoments = env.keyMoments.filter((km) => {
    if (km.startYear === null) return false;
    const eYear = km.endYear ?? km.startYear;
    return eYear >= domainStart && km.startYear <= domainEnd;
  });
  const topRows: Array<Array<{ start: number; end: number }>> = [];
  const momentDrafts: Array<{
    moment: ParsedKeyMoment;
    placed: HorizontalMarkPlacement;
    row: number;
  }> = [];

  for (const moment of datedMoments) {
    const sYear = moment.startYear ?? env.birthYear;
    const eYear = moment.endYear ?? sYear;
    const placed = placeHorizontalMark({
      rawX1: xScale(sYear),
      rawX2: xScale(eYear),
      allowPeriod: moment.isSpan,
      labelWidth: estimateLabelWidthPx(moment.title) + 8,
      pointRadius: MOMENT_POINT_RADIUS,
      leftEdge,
      rightEdge,
      totalWidth,
    });
    const row =
      packIntervalIntoRows(topRows, placed.occStart, placed.occEnd) + 1;
    momentDrafts.push({ moment, placed, row });
  }

  const topRowCount = Math.max(2, topRows.length + 1);
  const topLaneHeight = LANE_PADDING_Y * 2 + topRowCount * TOP_ROW_PITCH;
  const momentMarks: MomentMarkLayout[] = momentDrafts.map(
    ({ moment, placed, row }) => {
      const labelY = LANE_PADDING_Y + (topRowCount - 1 - row) * TOP_ROW_PITCH;
      const lineY =
        labelY +
        LABEL_TEXT_HEIGHT_PX +
        PERSON_LABEL_GAP +
        PERIOD_LINE_HEIGHT / 2;
      const dotY = labelY + LABEL_TEXT_HEIGHT_PX / 2;
      return {
        moment,
        isPeriod: placed.isPeriod,
        x1: placed.x1,
        x2: placed.x2,
        labelX: placed.labelX,
        labelAnchor: placed.labelAnchor,
        row,
        labelY,
        lineY,
        dotY,
        hitX: placed.hitX,
        hitWidth: placed.hitWidth,
        midX: placed.midX,
      };
    },
  );

  const subjectPlaced = placeHorizontalMark({
    rawX1: birthX,
    rawX2: deathX,
    allowPeriod: !env.isPoint,
    labelWidth: estimateLabelWidthPx(env.subject.name) + 12,
    pointRadius: POINT_RADIUS,
    leftEdge,
    rightEdge,
    totalWidth,
    startApproximate: env.startApproximate,
    endApproximate: env.endApproximate,
  });
  const subjLabelY = LANE_PADDING_Y + (topRowCount - 1) * TOP_ROW_PITCH;
  const subjectMark: SubjectMarkLayout = {
    isPeriod: subjectPlaced.isPeriod,
    x1: subjectPlaced.x1,
    x2: subjectPlaced.x2,
    approxStart: Boolean(env.startApproximate),
    approxEnd: Boolean(env.endApproximate),
    labelX: subjectPlaced.labelX,
    labelAnchor: subjectPlaced.labelAnchor,
    labelY: subjLabelY,
    lineY:
      subjLabelY +
      LABEL_TEXT_HEIGHT_PX +
      PERSON_LABEL_GAP +
      PERIOD_LINE_HEIGHT / 2,
    dotY: subjLabelY + LABEL_TEXT_HEIGHT_PX / 2,
  };

  // Pack World Events below the axis (row 0 nearest the axis, stacking downward,
  // prioritizing higher relevanceScore so the most important events sit closest
  // to the axis). Events extending past the left/right bounds bleed into the
  // edge fade ("fog"), matching the main timeline's overflow treatment.
  const prioritized = [...events].sort(
    (a, b) => b.relevanceScore - a.relevanceScore || a.startYear - b.startYear,
  );
  const eventRows: Array<Array<{ start: number; end: number }>> = [];
  const eventMarks: EventMarkLayout[] = [];
  let eventsOverflowLeft = false;
  let eventsOverflowRight = false;

  for (const event of prioritized) {
    const placed = placeHorizontalMark({
      rawX1: xScale(event.startYear),
      rawX2: xScale(event.endYear),
      allowPeriod: !event.isPoint,
      labelWidth: estimateLabelWidthPx(event.name) + 8,
      pointRadius: POINT_RADIUS,
      leftEdge,
      rightEdge,
      totalWidth,
      allowOverflowBleed: true,
      startApproximate: event.startApproximate,
      endApproximate: event.endApproximate,
    });
    if (placed.clipsLeft) eventsOverflowLeft = true;
    if (placed.clipsRight) eventsOverflowRight = true;

    const row = packIntervalIntoRows(eventRows, placed.occStart, placed.occEnd);
    const markerY = LANE_PADDING_Y + POINT_RADIUS + row * EVENT_ROW_PITCH;
    const labelY =
      markerY + PERIOD_LINE_HEIGHT / 2 + MILESTONES_MARKER_LABEL_GAP;
    eventMarks.push({
      event,
      isPeriod: placed.isPeriod,
      x1: placed.x1,
      x2: placed.x2,
      approxStart: Boolean(event.startApproximate) && !placed.clipsLeft,
      approxEnd: Boolean(event.endApproximate) && !placed.clipsRight,
      labelX: placed.labelX,
      labelAnchor: placed.labelAnchor,
      row,
      markerY,
      labelY,
      hitX: placed.hitX,
      hitWidth: placed.hitWidth,
      midX: placed.midX,
    });
  }

  const bottomRowCount = Math.max(1, eventRows.length);
  const bottomLaneHeight =
    LANE_PADDING_Y * 2 + bottomRowCount * EVENT_ROW_PITCH;

  return {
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
  };
}

// Projected PeopleLane-style bar for a hovered contemporary connection,
// drawn directly above the subject mark so lifespans can be compared visually.
export function layoutProjectedConnection(
  hoveredConnection: HoveredTimelineConnection | null,
  xScale: d3.ScaleLinear<number, number>,
  totalWidth: number,
  subjectLineY: number,
): ProjectedConnectionLayout | null {
  if (
    hoveredConnection?.relationToLife !== 'during' ||
    hoveredConnection.startYear === null
  ) {
    return null;
  }
  const leftEdge = LANE_CAPTION_GUTTER_PX + LEFT_EDGE_PADDING_PX;
  const rightEdge = totalWidth - RIGHT_EDGE_PADDING_PX;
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
    subjectLineY - TOP_ROW_PITCH,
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
}
