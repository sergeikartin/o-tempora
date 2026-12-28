import { type ScaleLinear, scaleLinear } from 'd3-scale';
import {
  DEFAULT_VIEWPORT_END_YEAR,
  DEFAULT_VIEWPORT_START_YEAR,
  HIT_AREA_PADDING_PX,
  LABEL_TEXT_HEIGHT_PX,
  LANE_PADDING_Y,
  PAN_MIN_YEAR,
  PERIOD_LINE_HEIGHT,
  PERSON_LABEL_GAP,
  PERSON_ROW_PITCH,
} from '../../shared/config';
import { today } from '../../shared/lib/date';

export function pointLabelY(markerY: number, lineCount: number): number {
  return markerY - ((lineCount - 1) * LABEL_TEXT_HEIGHT_PX) / 2;
}

export function pointHitY(markerY: number, lineCount: number): number {
  return markerY - (lineCount * LABEL_TEXT_HEIGHT_PX) / 2 - HIT_AREA_PADDING_PX;
}

export function pointHitHeight(lineCount: number): number {
  return lineCount * LABEL_TEXT_HEIGHT_PX + HIT_AREA_PADDING_PX * 2;
}

export function personLabelYForRow(row: number, rowCount: number): number {
  return LANE_PADDING_Y + (rowCount - 1 - row) * PERSON_ROW_PITCH;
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
  if (rowCount === 0) return LANE_PADDING_Y * 2;
  return LANE_PADDING_Y + rowCount * PERSON_ROW_PITCH;
}

export const DEFAULT_VISIBLE_YEARS =
  DEFAULT_VIEWPORT_END_YEAR - DEFAULT_VIEWPORT_START_YEAR;

export const FALLBACK_VIEWPORT_WIDTH_PX = 1000;
export const VIEWPORT_BUFFER_RATIO = 0.5;

// Fixed horizontal scale shared by TimelineCanvas, Minimap, Scrubber, and
// data-pipeline's offline row packing (`REFERENCE_SCALE_PIXELS_PER_YEAR`,
// 1000 / 120 px/year — roughly one century per desktop viewport).
export const REFERENCE_PIXELS_PER_YEAR =
  FALLBACK_VIEWPORT_WIDTH_PX / DEFAULT_VISIBLE_YEARS;

export function buildXScale(
  pixelsPerYear: number = REFERENCE_PIXELS_PER_YEAR,
): {
  scale: ScaleLinear<number, number>;
  totalWidth: number;
} {
  const maxYear = today();
  const totalYears = maxYear - PAN_MIN_YEAR;
  const totalWidth = totalYears * pixelsPerYear;
  const scale = scaleLinear()
    .domain([PAN_MIN_YEAR, maxYear])
    .range([0, totalWidth]);
  return { scale, totalWidth };
}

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
