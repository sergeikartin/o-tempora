import { type CSSProperties, useMemo } from 'react';
import {
  AXIS_HEIGHT,
  phaseOffsetYears,
  RULER_HEIGHT,
  RULER_LABEL_ROW_HEIGHT,
  selectTimelineGridCadence,
  selectYearAxisLabelStep,
  type TimelineLinearScale,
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
   * CuriosityFigure). Clamps edge labels inward inside `[left, totalWidth - right]`
   * and suppresses colliding lower-priority neighbors (century > unclamped > clamped).
   */
  edgeInsets?: YearAxisEdgeInsets;
}

interface AxisLabel {
  year: number;
  text: string;
  x: number;
  isCentury: boolean;
}

const MIN_LABEL_GAP_PX = 6;

function estimateAxisLabelWidthPx(text: string, isCentury: boolean): number {
  return isCentury ? text.length * 6.5 + 16 : text.length * 6 + 4;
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
  const rawLabels = roundTickYearsInRange(
    clampedStart,
    clampedEnd,
    stepYears,
  ).map((year) => {
    const isCentury = isRoundTickYear(year, majorSeamYears);
    const text = formatYear(year);
    return {
      year,
      text,
      x: xScale(year),
      isCentury,
    };
  });

  if (!edgeInsets) return rawLabels;

  interface PlacedLabel extends AxisLabel {
    halfW: number;
    priority: number;
  }

  const kept: PlacedLabel[] = [];
  for (const label of rawLabels) {
    const halfW = estimateAxisLabelWidthPx(label.text, label.isCentury) / 2;
    const minX = edgeInsets.left + halfW;
    const maxX = totalWidth - edgeInsets.right - halfW;
    const clampedX =
      minX <= maxX ? Math.min(maxX, Math.max(minX, label.x)) : totalWidth / 2;
    const wasClamped = Math.abs(clampedX - label.x) > 0.5;
    const candidate: PlacedLabel = {
      ...label,
      x: clampedX,
      halfW,
      priority: label.isCentury ? 2 : wasClamped ? 0 : 1,
    };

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
