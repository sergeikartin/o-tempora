import { area, curveMonotoneX } from 'd3-shape';
import { useMemo } from 'react';
import { m } from '../../shared/paraglide/messages.js';
import type { HistoricalEvent, Person } from '../../shared/types';
import styles from './Minimap.module.css';
import { computeDensityProfile, logScaleHeightPx } from './minimap';
import {
  FALLBACK_VIEWPORT_WIDTH_PX,
  REFERENCE_PIXELS_PER_YEAR,
} from './options';
import {
  type TimelineRangeSliderProps,
  useTimelineRangeSlider,
} from './use-range-slider';

// Mirrors min-width on .viewportRect in Minimap.module.css.
const MIN_VIEWPORT_RECT_PX = 24;

// SVG viewBox space for the ridge: arbitrary units scaled to the track by
// preserveAspectRatio="none", so resizing never recomputes the path.
const RIDGE_VIEWBOX_HEIGHT = 100;
const RIDGE_BASELINE = RIDGE_VIEWBOX_HEIGHT / 2;

interface MinimapProps extends TimelineRangeSliderProps {
  people: Person[];
  events: HistoricalEvent[];
  // Resolves an id set to its rows, with the same resolvers PeopleLane and
  // EventsLane use (map-to-items.ts's computeRowAssignment), called with the
  // filtered ids so the depth matches what is stacked on canvas.
  personRowFor: (ids: string[]) => Map<string, number>;
  eventsRowFor: (ids: string[]) => Map<string, number>;
}

// An SVG area sparkline over the full pannable range, People's Row Depth
// mirrored above a center baseline against Events below (web/docs/adr/0004).
// Shares year-based track/thumb/keyboard mechanics with Scrubber via
// useTimelineRangeSlider.
export function Minimap({
  people,
  events,
  personRowFor,
  eventsRowFor,
  viewportRange,
  onSeekCenterYear,
  onJumpCenterYear,
}: MinimapProps) {
  const { trackRef, centuryTicks, isDragging, trackProps, thumbProps } =
    useTimelineRangeSlider({
      viewportRange,
      onSeekCenterYear,
      onJumpCenterYear,
      ariaLabel: m.minimapAriaLabel(),
      fallbackTrackWidthPx: FALLBACK_VIEWPORT_WIDTH_PX,
      minThumbWidthPx: MIN_VIEWPORT_RECT_PX,
    });

  // The fixed Reference Scale computeRowAssignment uses: row gaps and label
  // widths are fixed pixel quantities, so another pixels-per-year packs
  // differently and the depth shown would disagree with the canvas
  // (web/docs/adr/0004).
  const profile = useMemo(
    () =>
      computeDensityProfile(
        people,
        events,
        REFERENCE_PIXELS_PER_YEAR,
        personRowFor,
        eventsRowFor,
      ),
    [people, events, personRowFor, eventsRowFor],
  );
  const bucketCount = profile.years.length;
  const maxPeopleDepth = Math.max(1, ...profile.peopleDepth);
  const maxEventsDepth = Math.max(1, ...profile.eventsDepth);

  const { peoplePath, eventsPath } = useMemo(() => {
    const peopleArea = area<number>()
      .x((_depth, i) => i)
      .y0(RIDGE_BASELINE)
      .y1(
        (depth) =>
          RIDGE_BASELINE -
          logScaleHeightPx(depth, maxPeopleDepth, RIDGE_BASELINE),
      )
      .curve(curveMonotoneX);
    const eventsArea = area<number>()
      .x((_depth, i) => i)
      .y0(RIDGE_BASELINE)
      .y1(
        (depth) =>
          RIDGE_BASELINE +
          logScaleHeightPx(depth, maxEventsDepth, RIDGE_BASELINE),
      )
      .curve(curveMonotoneX);
    return {
      peoplePath: peopleArea(profile.peopleDepth) ?? '',
      eventsPath: eventsArea(profile.eventsDepth) ?? '',
    };
  }, [profile, maxPeopleDepth, maxEventsDepth]);

  return (
    <div className={styles.wrapper}>
      <div
        ref={trackRef}
        className={styles.track}
        data-testid="minimap-track"
        {...trackProps}
      >
        <div className={styles.ridgeArea}>
          <svg
            className={styles.ridge}
            data-testid="minimap-ridge"
            viewBox={`0 0 ${bucketCount - 1} ${RIDGE_VIEWBOX_HEIGHT}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <line
              className={styles.baseline}
              x1={0}
              x2={bucketCount - 1}
              y1={RIDGE_BASELINE}
              y2={RIDGE_BASELINE}
            />
            <path
              className={styles.peopleArea}
              data-testid="minimap-people-area"
              d={peoplePath}
            />
            <path
              className={styles.eventsArea}
              data-testid="minimap-events-area"
              d={eventsPath}
            />
          </svg>
        </div>
        <div
          className={styles.centuryStrip}
          data-testid="minimap-century-strip"
          aria-hidden="true"
        >
          {centuryTicks.map((tick) => (
            <div
              key={tick.startYear}
              className={styles.centuryTick}
              style={{ left: `${tick.leftPercent}%` }}
            >
              {tick.showLabel && (
                <span
                  className={styles.centuryLabel}
                  data-align={tick.labelAlign}
                >
                  {tick.label}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
      <div
        className={
          isDragging
            ? `${styles.viewportRect} ${styles.dragging}`
            : styles.viewportRect
        }
        data-testid="minimap-viewport-rect"
        {...thumbProps}
      />
    </div>
  );
}
