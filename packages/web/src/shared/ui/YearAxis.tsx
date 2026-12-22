import type * as d3 from 'd3';
import {
  type CSSProperties,
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import {
  AXIS_HEIGHT,
  CENTURY_STEP_YEARS,
  DECADE_STEP_YEARS,
  MIN_DECADE_LABEL_SPACING_PX,
  phaseOffsetYears,
  RULER_HEIGHT,
  RULER_LABEL_ROW_HEIGHT,
  type ZoomAnimationHandle,
  zoomAnimationCounterScaleCss,
  zoomAnimationGroupTransformCss,
} from '../config';
import {
  formatYear,
  isRoundTickYear,
  roundTickYearsInRange,
} from '../lib/date';
import styles from './YearAxis.module.css';

interface YearAxisProps {
  xScale: d3.ScaleLinear<number, number>;
  visibleStartYear: number;
  visibleEndYear: number;
}

interface DecadeLabel {
  year: number;
  x: number;
  isCentury: boolean;
}

function decadeLabelsInRange(
  startYear: number,
  endYear: number,
  xScale: d3.ScaleLinear<number, number>,
): DecadeLabel[] {
  const [domainStart, domainEnd] = xScale.domain();
  const clampedStart = Math.max(startYear, domainStart ?? startYear);
  const clampedEnd = Math.min(endYear, domainEnd ?? endYear);
  return roundTickYearsInRange(clampedStart, clampedEnd, DECADE_STEP_YEARS).map(
    (year) => ({
      year,
      x: xScale(year),
      isCentury: isRoundTickYear(year, CENTURY_STEP_YEARS),
    }),
  );
}

// The ruler's ticks are pure CSS: two layered repeating background gradients
// on .ruler (decade/century, see YearAxis.module.css), sized and phased via
// custom properties derived from xScale.domain()[0] so the axis works for both
// the full-history timeline and any lifespan-fitted domain (BCE, CE, or
// crossing year 0).
export const YearAxis = forwardRef<ZoomAnimationHandle, YearAxisProps>(
  function YearAxis({ xScale, visibleStartYear, visibleEndYear }, ref) {
    const axisRef = useRef<HTMLDivElement>(null);
    const [domainStart = 0] = xScale.domain();
    const totalWidth = xScale.range()[1] ?? 0;
    const pixelsPerYear = xScale(1) - xScale(0);
    const showDecadeLabels =
      pixelsPerYear * DECADE_STEP_YEARS >= MIN_DECADE_LABEL_SPACING_PX;

    const labels = useMemo(
      () => decadeLabelsInRange(visibleStartYear, visibleEndYear, xScale),
      [xScale, visibleStartYear, visibleEndYear],
    );

    const sharedTickSizeVars = {
      '--decade-tick-px': `${pixelsPerYear * DECADE_STEP_YEARS}px`,
      '--century-tick-px': `${pixelsPerYear * CENTURY_STEP_YEARS}px`,
    };

    const boundaryX = Math.min(Math.max(xScale(0), 0), totalWidth);
    const bceOriginYear = domainStart;
    const ceOriginYear = Math.max(domainStart, 0);

    const bceRulerStyle = {
      height: RULER_HEIGHT,
      width: boundaryX,
      ...sharedTickSizeVars,
      '--decade-tick-offset-px': `${pixelsPerYear * phaseOffsetYears(DECADE_STEP_YEARS, 1, bceOriginYear)}px`,
      '--century-tick-offset-px': `${pixelsPerYear * phaseOffsetYears(CENTURY_STEP_YEARS, 1, bceOriginYear)}px`,
    } as CSSProperties;
    const ceRulerStyle = {
      height: RULER_HEIGHT,
      width: totalWidth - boundaryX,
      ...sharedTickSizeVars,
      '--decade-tick-offset-px': `${pixelsPerYear * phaseOffsetYears(DECADE_STEP_YEARS, 0, ceOriginYear)}px`,
      '--century-tick-offset-px': `${pixelsPerYear * phaseOffsetYears(CENTURY_STEP_YEARS, 0, ceOriginYear)}px`,
    } as CSSProperties;

    // biome-ignore lint/correctness/useExhaustiveDependencies: xScale isn't read in the body — it's a trigger so this transform reset commits atomically with the new label positions above, on the same xScale change
    useLayoutEffect(() => {
      const axis = axisRef.current;
      if (!axis) return;
      axis.style.transform = '';
      axis.style.willChange = '';
      axis
        .querySelectorAll<HTMLElement>('.year-axis-label-scale')
        .forEach((el) => {
          el.style.transform = '';
        });
    }, [xScale]);

    useImperativeHandle(
      ref,
      () => ({
        beginZoomAnimation() {
          const axis = axisRef.current;
          if (!axis) return;
          axis.style.willChange = 'transform';
        },
        applyZoomTransform(transform) {
          const axis = axisRef.current;
          if (!axis) return;
          axis.style.transform = zoomAnimationGroupTransformCss(transform);
          axis
            .querySelectorAll<HTMLElement>('.year-axis-label-scale')
            .forEach((el) => {
              el.style.transform = zoomAnimationCounterScaleCss(transform.sx);
            });
        },
      }),
      [],
    );

    return (
      <div
        ref={axisRef}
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
          {labels.map((label) =>
            label.isCentury || showDecadeLabels ? (
              <span
                key={label.year}
                className={`year-axis-label ${styles.label} ${label.isCentury ? `year-axis-label-century ${styles.centuryLabel}` : ''}`}
                style={{ left: label.x }}
              >
                <span
                  className={`year-axis-label-scale ${styles.labelScale} ${label.isCentury ? styles.centuryLabelScale : ''}`}
                >
                  {formatYear(label.year)}
                </span>
              </span>
            ) : null,
          )}
        </div>
      </div>
    );
  },
);
