import { type CSSProperties, useMemo } from 'react';
import {
  AXIS_HEIGHT,
  phaseOffsetYears,
  RULER_HEIGHT,
  RULER_LABEL_ROW_HEIGHT,
  selectTimelineGridCadence,
  selectYearAxisLabelStep,
  type TimelineLinearScale,
  YEAR_AXIS_LABEL_STEP_LADDER,
} from '../config';
import {
  formatYear,
  isRoundTickYear,
  roundTickYearsInRange,
} from '../lib/date';
import styles from './YearAxis.module.css';

export interface YearAxisEdgeInsets {
  left: number;
  right: number;
}

interface YearAxisProps {
  xScale: TimelineLinearScale;
  visibleStartYear: number;
  visibleEndYear: number;
  /**
   * Optional insets for fixed-width timeline cards (ProfileTimeline,
   * PanoramicAxisBand). Clamps edge labels inward inside `[left, totalWidth - right]`,
   * steps up cleanly when localized labels would collide inside the range, and
   * suppresses colliding lower-priority edge neighbors (century > unclamped > clamped).
   */
  edgeInsets?: YearAxisEdgeInsets;
}

interface AxisLabel {
  year: number;
  text: string;
  x: number;
  isCentury: boolean;
}

interface PlacedLabel extends AxisLabel {
  halfW: number;
  wasClamped: boolean;
  priority: number;
}

const MIN_LABEL_GAP_PX = 4;

function estimateTextWidthPx(text: string, charPx: number): number {
  let width = 0;
  for (const ch of text) {
    width += ch === ' ' || ch === '.' ? charPx * 0.5 : charPx;
  }
  return width;
}

function estimateAxisLabelWidthPx(text: string, isCentury: boolean): number {
  return isCentury
    ? estimateTextWidthPx(text, 5.9) + 15
    : estimateTextWidthPx(text, 5.9) + 1;
}

function buildPlacedLabels(
  clampedStart: number,
  clampedEnd: number,
  totalWidth: number,
  xScale: TimelineLinearScale,
  stepYears: number,
  majorSeamYears: number,
  edgeInsets: YearAxisEdgeInsets,
): PlacedLabel[] {
  return roundTickYearsInRange(clampedStart, clampedEnd, stepYears).map(
    (year) => {
      const isCentury = isRoundTickYear(year, majorSeamYears);
      const text = formatYear(year);
      const rawX = xScale(year);
      const halfW = estimateAxisLabelWidthPx(text, isCentury) / 2;
      const minX = edgeInsets.left + halfW;
      const maxX = totalWidth - edgeInsets.right - halfW;
      const clampedX =
        minX <= maxX ? Math.min(maxX, Math.max(minX, rawX)) : totalWidth / 2;
      const wasClamped = Math.abs(clampedX - rawX) > 0.5;
      return {
        year,
        text,
        x: clampedX,
        isCentury,
        halfW,
        wasClamped,
        priority: isCentury ? 2 : wasClamped ? 0 : 1,
      };
    },
  );
}

function hasInteriorCollision(placed: readonly PlacedLabel[]): boolean {
  for (let i = 1; i < placed.length; i += 1) {
    const prev = placed[i - 1];
    const curr = placed[i];
    if (!prev || !curr) continue;
    if (prev.wasClamped || curr.wasClamped) continue;
    if (curr.x - curr.halfW < prev.x + prev.halfW + MIN_LABEL_GAP_PX) {
      return true;
    }
  }
  return false;
}

function labelsInRange(
  startYear: number,
  endYear: number,
  xScale: TimelineLinearScale,
  stepYears: number,
  majorSeamYears: number,
  edgeInsets?: YearAxisEdgeInsets,
): AxisLabel[] {
  const [domainStart, domainEnd] = xScale.domain();
  const totalWidth = xScale.range()[1] ?? 0;
  const clampedStart = Math.max(startYear, domainStart ?? startYear);
  const clampedEnd = Math.min(endYear, domainEnd ?? endYear);

  if (!edgeInsets) {
    return roundTickYearsInRange(clampedStart, clampedEnd, stepYears).map(
      (year) => ({
        year,
        text: formatYear(year),
        x: xScale(year),
        isCentury: isRoundTickYear(year, majorSeamYears),
      }),
    );
  }

  // Step up along the clean label-step ladder whenever localized interior
  // labels (e.g. Russian "400 до н. э." beside "1 до н. э.") would collide
  // at the base step, avoiding asymmetric dropouts across BCE vs. CE.
  const startIdx = Math.max(
    0,
    YEAR_AXIS_LABEL_STEP_LADDER.findIndex((step) => step >= stepYears),
  );
  let placed = buildPlacedLabels(
    clampedStart,
    clampedEnd,
    totalWidth,
    xScale,
    YEAR_AXIS_LABEL_STEP_LADDER[startIdx] ?? stepYears,
    majorSeamYears,
    edgeInsets,
  );
  for (
    let idx = startIdx + 1;
    idx < YEAR_AXIS_LABEL_STEP_LADDER.length && hasInteriorCollision(placed);
    idx += 1
  ) {
    const nextStep = YEAR_AXIS_LABEL_STEP_LADDER[idx];
    if (nextStep === undefined) break;
    placed = buildPlacedLabels(
      clampedStart,
      clampedEnd,
      totalWidth,
      xScale,
      nextStep,
      majorSeamYears,
      edgeInsets,
    );
  }

  const kept: PlacedLabel[] = [];
  for (const candidate of placed) {
    let dominated = false;
    while (kept.length > 0) {
      const prev = kept[kept.length - 1];
      if (!prev) break;
      const overlaps =
        candidate.x - candidate.halfW < prev.x + prev.halfW + MIN_LABEL_GAP_PX;
      if (!overlaps) break;
      if (candidate.priority > prev.priority) {
        kept.pop();
      } else {
        dominated = true;
        break;
      }
    }
    if (!dominated) kept.push(candidate);
  }

  return kept.map(({ year, text, x, isCentury }) => ({
    year,
    text,
    x,
    isCentury,
  }));
}

// The ruler's ticks are pure CSS: two layered repeating background gradients
// on .ruler (decade/century, see YearAxis.module.css), sized and phased via
// custom properties derived from xScale.domain()[0] so the axis works for both
// the full-history timeline and any lifespan-fitted domain (BCE, CE, or
// crossing year 0).
export function YearAxis({
  xScale,
  visibleStartYear,
  visibleEndYear,
  edgeInsets,
}: YearAxisProps) {
  const [domainStart = 0] = xScale.domain();
  const totalWidth = xScale.range()[1] ?? 0;
  const pixelsPerYear = xScale(1) - xScale(0);
  const { minorTickYears, majorSeamYears } =
    selectTimelineGridCadence(pixelsPerYear);
  const labelStep = selectYearAxisLabelStep(pixelsPerYear);
  const edgeLeft = edgeInsets?.left;
  const edgeRight = edgeInsets?.right;

  const labels = useMemo(
    () =>
      labelsInRange(
        visibleStartYear,
        visibleEndYear,
        xScale,
        labelStep,
        majorSeamYears,
        edgeLeft !== undefined && edgeRight !== undefined
          ? { left: edgeLeft, right: edgeRight }
          : undefined,
      ),
    [
      xScale,
      visibleStartYear,
      visibleEndYear,
      labelStep,
      majorSeamYears,
      edgeLeft,
      edgeRight,
    ],
  );

  // CSS custom properties carry the active minor/major tick cadence
  // (10y/100y at Reference Scale, stepping up on multi-century cutouts).
  const sharedTickSizeVars = {
    '--decade-tick-px': `${pixelsPerYear * minorTickYears}px`,
    '--century-tick-px': `${pixelsPerYear * majorSeamYears}px`,
  };

  const boundaryX = Math.min(Math.max(xScale(0), 0), totalWidth);
  const bceOriginYear = domainStart;
  const ceOriginYear = Math.max(domainStart, 0);

  const bceRulerStyle = {
    height: RULER_HEIGHT,
    width: boundaryX,
    ...sharedTickSizeVars,
    '--decade-tick-offset-px': `${pixelsPerYear * phaseOffsetYears(minorTickYears, 1, bceOriginYear)}px`,
    '--century-tick-offset-px': `${pixelsPerYear * phaseOffsetYears(majorSeamYears, 1, bceOriginYear)}px`,
  } as CSSProperties;
  const ceRulerStyle = {
    height: RULER_HEIGHT,
    width: totalWidth - boundaryX,
    ...sharedTickSizeVars,
    '--decade-tick-offset-px': `${pixelsPerYear * phaseOffsetYears(minorTickYears, 0, ceOriginYear)}px`,
    '--century-tick-offset-px': `${pixelsPerYear * phaseOffsetYears(majorSeamYears, 0, ceOriginYear)}px`,
  } as CSSProperties;

  return (
    <div
      className={styles.axis}
      style={{ width: totalWidth, height: AXIS_HEIGHT }}
    >
      <div className={styles.rulerRow} style={{ width: totalWidth }}>
        <div
          className={`year-axis-ruler-bce ${styles.ruler}`}
          style={bceRulerStyle}
        />
        <div
          className={`year-axis-ruler ${styles.ruler}`}
          style={ceRulerStyle}
        />
      </div>
      <div
        className={styles.labelRow}
        style={{ height: RULER_LABEL_ROW_HEIGHT }}
      >
        {labels.map((label) => (
          <span
            key={label.year}
            className={`year-axis-label ${styles.label} ${label.isCentury ? `year-axis-label-century ${styles.centuryLabel}` : ''}`}
            style={{ left: label.x }}
          >
            <span
              className={`year-axis-label-scale ${styles.labelScale} ${label.isCentury ? styles.centuryLabelScale : ''}`}
            >
              {label.text}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
