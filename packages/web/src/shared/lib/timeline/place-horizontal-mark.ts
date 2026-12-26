import { LANE_CAPTION_GUTTER_PX } from '../../config';
import {
  APPROX_BAR_TAIL_PX,
  APPROX_POINT_LABEL_OFFSET_PX,
  APPROX_POINT_TAIL_PX,
  POINT_LABEL_OFFSET_PX,
} from '../../types';

export const HORIZONTAL_COLLISION_GAP_PX = 14;
export const LEFT_EDGE_PADDING_PX = 10;
export const RIGHT_EDGE_PADDING_PX = 14;
const MIN_PERIOD_BAR_PX = 6;
const OVERFLOW_LABEL_INSET_PX = 10;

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

export function packIntervalIntoRows(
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

// Single horizontal placement rule shared by fixed-width timelines
// (ProfileTimeline and Landing Page CuriosityFigure): clamps/bleeds bars,
// flips labels when they would overflow the right edge, and falls back to the
// left edge when narrow.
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
  const pointApprox = Boolean(startApproximate || endApproximate);
  const pointExtent = pointApprox ? APPROX_POINT_TAIL_PX : pointRadius;
  const pointLabelOffset = pointApprox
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
