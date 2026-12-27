import { m } from '../../shared/paraglide/messages.js';
import styles from './Scrubber.module.css';
import {
  type TimelineRangeSliderProps,
  useTimelineRangeSlider,
} from './use-range-slider';

// Mirrors the visible floor for a thumb whose span is a sliver of the whole range.
const THUMB_MIN_WIDTH_PX = 16;
const FALLBACK_SCRUBBER_WIDTH_PX = 360;

// The phone-width stand-in for the Minimap: century ticks over the full
// pannable range with a thumb for the visible viewport. Shares year-based
// track/thumb/keyboard mechanics with Minimap via useTimelineRangeSlider.
export function Scrubber({
  viewportRange,
  onSeekCenterYear,
  onJumpCenterYear,
}: TimelineRangeSliderProps) {
  const { trackRef, centuryTicks, trackProps, thumbProps } =
    useTimelineRangeSlider({
      viewportRange,
      onSeekCenterYear,
      onJumpCenterYear,
      ariaLabel: m.scrubberAriaLabel(),
      fallbackTrackWidthPx: FALLBACK_SCRUBBER_WIDTH_PX,
      minThumbWidthPx: THUMB_MIN_WIDTH_PX,
    });

  return (
    <div
      ref={trackRef}
      className={styles.track}
      data-testid="scrubber-track"
      {...trackProps}
    >
      <div className={styles.ticks} aria-hidden="true">
        {centuryTicks.map((tick) => (
          <div
            key={tick.startYear}
            className={styles.tick}
            style={{ left: `${tick.leftPercent}%` }}
          >
            {tick.showLabel && (
              <span className={styles.tickLabel} data-align={tick.labelAlign}>
                {tick.label}
              </span>
            )}
          </div>
        ))}
      </div>
      <div
        className={styles.thumb}
        data-testid="scrubber-thumb"
        {...thumbProps}
      />
    </div>
  );
}
