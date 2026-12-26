import * as d3 from 'd3';
import {
  DEFAULT_VIEWPORT_END_YEAR,
  DEFAULT_VIEWPORT_START_YEAR,
  HIT_AREA_PADDING_PX,
  LABEL_TEXT_HEIGHT_PX,
  LANE_CAPTION_GUTTER_PX,
  LANE_PADDING_Y,
  MILESTONES_MARKER_LABEL_GAP,
  PAN_MIN_YEAR,
  PERIOD_LINE_HEIGHT,
  PERSON_LABEL_GAP,
  PERSON_ROW_PITCH,
  ROW_GAP,
  SELECTED_LINE_HEIGHT_PX,
  SELECTED_POINT_RADIUS_PX,
  SELECTION_HALO_PX,
} from '../../shared/config';
import { today } from '../../shared/lib/date';
import {
  APPROX_BAR_TAIL_PX,
  APPROX_POINT_LABEL_OFFSET_PX,
  APPROX_POINT_TAIL_PX,
  estimateLabelWidthPx,
  POINT_LABEL_OFFSET_PX,
  POINT_RADIUS,
  wrapMarkLabelLines,
} from '../../shared/types';

export {
  APPROX_BAR_TAIL_PX,
  APPROX_POINT_LABEL_OFFSET_PX,
  APPROX_POINT_TAIL_PX,
  estimateLabelWidthPx,
  HIT_AREA_PADDING_PX,
  LANE_CAPTION_GUTTER_PX,
  PERIOD_LINE_HEIGHT,
  POINT_LABEL_OFFSET_PX,
  POINT_RADIUS,
  SELECTED_LINE_HEIGHT_PX,
  SELECTED_POINT_RADIUS_PX,
  SELECTION_HALO_PX,
  wrapMarkLabelLines,
};

export const LANE_TOP_PADDING = LANE_PADDING_Y;
export { MILESTONES_MARKER_LABEL_GAP, PERSON_ROW_PITCH, ROW_GAP };

export const MILESTONES_LABEL_LINE_HEIGHT_PX = LABEL_TEXT_HEIGHT_PX;

export function pointLabelY(markerY: number, lineCount: number): number {
  return markerY - ((lineCount - 1) * MILESTONES_LABEL_LINE_HEIGHT_PX) / 2;
}

export function pointHitY(markerY: number, lineCount: number): number {
  return (
    markerY -
    (lineCount * MILESTONES_LABEL_LINE_HEIGHT_PX) / 2 -
    HIT_AREA_PADDING_PX
  );
}

export function pointHitHeight(lineCount: number): number {
  return lineCount * MILESTONES_LABEL_LINE_HEIGHT_PX + HIT_AREA_PADDING_PX * 2;
}

export function personLabelYForRow(row: number, rowCount: number): number {
  return LANE_TOP_PADDING + (rowCount - 1 - row) * PERSON_ROW_PITCH;
}

export function personLineCenterYForRow(row: number, rowCount: number): number {
  return (
    personLabelYForRow(row, rowCount) +
    LABEL_TEXT_HEIGHT_PX +
    PERSON_LABEL_GAP +
    PERIOD_LINE_HEIGHT / 2
  );
}

export function personLaneHeight(rowCount: number): number {
  if (rowCount === 0) return LANE_TOP_PADDING * 2;
  return LANE_TOP_PADDING + rowCount * PERSON_ROW_PITCH;
}

export const MIN_YEAR = PAN_MIN_YEAR;

export function buildXScale(pixelsPerYear: number): {
  scale: d3.ScaleLinear<number, number>;
  totalWidth: number;
} {
  const maxYear = today();
  const totalYears = maxYear - MIN_YEAR;
  const totalWidth = totalYears * pixelsPerYear;
  const scale = d3
    .scaleLinear()
    .domain([MIN_YEAR, maxYear])
    .range([0, totalWidth]);
  return { scale, totalWidth };
}

export const DEFAULT_VISIBLE_YEARS =
  DEFAULT_VIEWPORT_END_YEAR - DEFAULT_VIEWPORT_START_YEAR;

export const FALLBACK_VIEWPORT_WIDTH_PX = 1000;
export const VIEWPORT_BUFFER_RATIO = 0.5;

// Fixed horizontal scale shared by TimelineCanvas, Minimap, and data-pipeline's
// offline row packing (`REFERENCE_SCALE_PIXELS_PER_YEAR`, 1000 / 120 px/year —
// roughly one century per desktop viewport).
export const REFERENCE_PIXELS_PER_YEAR =
  FALLBACK_VIEWPORT_WIDTH_PX / DEFAULT_VISIBLE_YEARS;

const WHEEL_LINE_HEIGHT_PX = 16;

export function wheelDeltaPx(
  delta: number,
  deltaMode: number,
  pageSizePx: number,
): number {
  if (deltaMode === 1) return delta * WHEEL_LINE_HEIGHT_PX;
  if (deltaMode === 2) return delta * pageSizePx;
  return delta;
}

const KEY_PAN_RATIO = 0.1;
const KEY_PAN_LARGE_RATIO = 0.5;

export function keyPanStepPx(clientWidthPx: number, isLarge: boolean): number {
  return clientWidthPx * (isLarge ? KEY_PAN_LARGE_RATIO : KEY_PAN_RATIO);
}

const INERTIA_VELOCITY_WINDOW_MS = 100;
const INERTIA_TIME_CONSTANT_MS = 325;
export const INERTIA_MIN_SPEED_PX_PER_MS = 0.02;

export interface DragSample {
  timeMs: number;
  x: number;
}

export function releaseVelocityPxPerMs(
  samples: readonly DragSample[],
  releaseTimeMs: number,
): number {
  const recent = samples.filter(
    (sample) => releaseTimeMs - sample.timeMs <= INERTIA_VELOCITY_WINDOW_MS,
  );
  const first = recent[0];
  const last = recent[recent.length - 1];
  if (!first || !last || last.timeMs <= first.timeMs) return 0;
  return (last.x - first.x) / (last.timeMs - first.timeMs);
}

export function inertiaStep(
  velocityPxPerMs: number,
  dtMs: number,
): { distancePx: number; velocityPxPerMs: number } {
  const decay = Math.exp(-dtMs / INERTIA_TIME_CONSTANT_MS);
  return {
    distancePx: velocityPxPerMs * INERTIA_TIME_CONSTANT_MS * (1 - decay),
    velocityPxPerMs: velocityPxPerMs * decay,
  };
}

export interface LabelPinningHandle {
  pinLabelsToViewport: (scrollLeft: number) => void;
}
