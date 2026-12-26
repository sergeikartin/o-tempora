import {
  createLinearScale,
  LABEL_TEXT_HEIGHT_PX,
  LANE_CAPTION_GUTTER_PX,
  LANE_PADDING_Y,
  MILESTONES_MARKER_LABEL_GAP,
  PERIOD_LINE_HEIGHT,
  PERSON_LABEL_GAP,
  PERSON_ROW_PITCH,
  ROW_GAP,
  type TimelineLinearScale,
} from '../../../shared/config';
import {
  type HorizontalMarkPlacement,
  LEFT_EDGE_PADDING_PX,
  packIntervalIntoRows,
  placeHorizontalMark,
  RIGHT_EDGE_PADDING_PX,
} from '../../../shared/lib/timeline';
import { estimateLabelWidthPx, POINT_RADIUS } from '../../../shared/types';
import type {
  LifetimeEvent,
  ParsedKeyMoment,
  ProfileEnvironment,
} from './environment';

export const MOMENT_POINT_RADIUS = POINT_RADIUS;
export const FALLBACK_WIDTH_PX = 1100;

export const TOP_ROW_PITCH = PERSON_ROW_PITCH;
export const EVENT_ROW_PITCH =
  POINT_RADIUS +
  MILESTONES_MARKER_LABEL_GAP +
  LABEL_TEXT_HEIGHT_PX +
  ROW_GAP +
  POINT_RADIUS;

export interface HoveredTimelineConnection {
  id: string;
  name: string;
  color: string;
  startYear: number | null;
  endYear: number | null;
  startApproximate?: true;
  endApproximate?: true;
  spanLabel: string;
  relationToLife: 'before' | 'during' | 'after';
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
  approxStart: boolean;
  approxEnd: boolean;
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
  xScale: TimelineLinearScale;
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
  approxStart: boolean;
  approxEnd: boolean;
  lineY: number;
  labelX: number;
  labelY: number;
  extendsLeft: boolean;
  extendsRight: boolean;
  conn: HoveredTimelineConnection;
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
  const xScale = createLinearScale([domainStart, domainEnd], [0, totalWidth]);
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
      startApproximate: moment.startApproximate,
      endApproximate: moment.endApproximate,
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
        approxStart: Boolean(moment.startApproximate),
        approxEnd: Boolean(moment.endApproximate),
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
  // to the axis). Exclude off-domain connected events so they don't pile up on
  // the edges; events partially extending past the bounds bleed into the edge
  // fade ("fog"), matching the main timeline's overflow treatment.
  const visibleEvents = events.filter(
    (e) => e.endYear >= domainStart && e.startYear <= domainEnd,
  );
  const prioritized = [...visibleEvents].sort(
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
  xScale: TimelineLinearScale,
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
    approxStart: Boolean(hoveredConnection.startApproximate) && !extendsLeft,
    approxEnd: Boolean(hoveredConnection.endApproximate) && !extendsRight,
    lineY,
    labelX: Math.max(leftEdge + 4, labelX),
    labelY,
    extendsLeft,
    extendsRight,
    conn: hoveredConnection,
  };
}
