import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { formatYearRange } from '../../shared/lib/date';
import { useMeasuredWidthPx } from '../../shared/lib/viewport';
import { m } from '../../shared/paraglide/messages.js';
import { centuryStripTicks } from './minimap';
import { buildXScale, REFERENCE_PIXELS_PER_YEAR } from './options';
import styles from './Scrubber.module.css';

// Mirrors --scrubber-thumb-min-width in Scrubber.module.css: the visible floor
// for a thumb whose span is a sliver of the whole range.
const THUMB_MIN_WIDTH_PX = 16;
const FALLBACK_SCRUBBER_WIDTH_PX = 360;

// Keyboard step sizes for the slider (matches the 25-year zebra band & century cadence).
const SLIDER_STEP_YEARS = 25;
const SLIDER_PAGE_STEP_YEARS = 100;

interface ScrubberProps {
  viewportStartYear: number;
  viewportEndYear: number;
  onCenterYearChange: (centerYear: number) => void;
  onCenterYearJump: (centerYear: number) => void;
}

function thumbGeometry(
  startYear: number,
  endYear: number,
  domainMinYear: number,
  domainYears: number,
): { left: string; width: string } {
  const widthRatio = Math.min((endYear - startYear) / domainYears, 1);
  const centerRatio = ((startYear + endYear) / 2 - domainMinYear) / domainYears;
  const halfMinPx = THUMB_MIN_WIDTH_PX / 2;
  return {
    width: `max(${widthRatio * 100}%, ${THUMB_MIN_WIDTH_PX}px)`,
    left: `clamp(${halfMinPx}px, ${centerRatio * 100}%, calc(100% - ${halfMinPx}px))`,
  };
}

// The phone-width stand-in for the Minimap: century ticks over the full
// pannable range with a thumb for the visible viewport. A tap on the track
// jumps there; dragging the thumb pans; arrow/page/home/end keys step through
// time when the track slider is focused.
export function Scrubber({
  viewportStartYear,
  viewportEndYear,
  onCenterYearChange,
  onCenterYearJump,
}: ScrubberProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef({
    startYear: viewportStartYear,
    endYear: viewportEndYear,
  });
  viewportRef.current = {
    startYear: viewportStartYear,
    endYear: viewportEndYear,
  };
  // Active pointer and years from the pointer to the thumb's centre at grab
  // time, so the thumb doesn't snap its centre under the finger and a second
  // pointer never hijacks the drag.
  const grabRef = useRef<{ pointerId: number; offsetYears: number } | null>(
    null,
  );

  useEffect(() => {
    function clearGrabOnBlur() {
      grabRef.current = null;
    }
    window.addEventListener('blur', clearGrabOnBlur);
    return () => window.removeEventListener('blur', clearGrabOnBlur);
  }, []);

  const [domainMinYear, domainMaxYear] = useMemo(
    () => buildXScale(REFERENCE_PIXELS_PER_YEAR).scale.domain() as number[],
    [],
  ) as [number, number];
  const domainYears = domainMaxYear - domainMinYear;

  const trackWidthPx = useMeasuredWidthPx(trackRef);
  const centuryTicks = useMemo(
    () => centuryStripTicks(trackWidthPx || FALLBACK_SCRUBBER_WIDTH_PX),
    [trackWidthPx],
  );

  const centerYear = (viewportStartYear + viewportEndYear) / 2;

  function yearAtPointer(clientX: number): number | null {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return null;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return domainMinYear + ratio * domainYears;
  }

  function handleTrackPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const year = yearAtPointer(event.clientX);
    if (year !== null) onCenterYearJump(year);
  }

  function handleTrackKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    let targetYear: number | null = null;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
        targetYear = centerYear - SLIDER_STEP_YEARS;
        break;
      case 'ArrowRight':
      case 'ArrowUp':
        targetYear = centerYear + SLIDER_STEP_YEARS;
        break;
      case 'PageDown':
        targetYear = centerYear - SLIDER_PAGE_STEP_YEARS;
        break;
      case 'PageUp':
        targetYear = centerYear + SLIDER_PAGE_STEP_YEARS;
        break;
      case 'Home':
        targetYear = domainMinYear;
        break;
      case 'End':
        targetYear = domainMaxYear;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    const clamped = Math.min(
      Math.max(targetYear, domainMinYear),
      domainMaxYear,
    );
    if (event.repeat) onCenterYearChange(clamped);
    else onCenterYearJump(clamped);
  }

  function handleThumbPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.stopPropagation();
    if (grabRef.current !== null) return;
    const year = yearAtPointer(event.clientX);
    if (year === null) return;
    const { startYear, endYear } = viewportRef.current;
    grabRef.current = {
      pointerId: event.pointerId,
      offsetYears: year - (startYear + endYear) / 2,
    };
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // no-op — pointer capture can throw for an already-inactive pointerId
    }
  }

  function handleThumbPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const grab = grabRef.current;
    if (!grab || grab.pointerId !== event.pointerId) return;
    const year = yearAtPointer(event.clientX);
    if (year !== null) onCenterYearChange(year - grab.offsetYears);
  }

  function endThumbDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const grab = grabRef.current;
    if (!grab || grab.pointerId !== event.pointerId) return;
    grabRef.current = null;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      // no-op — see handleThumbPointerDown's comment
    }
  }

  return (
    <div
      ref={trackRef}
      className={styles.track}
      data-testid="scrubber-track"
      role="slider"
      tabIndex={0}
      aria-label={m.scrubberAriaLabel()}
      aria-valuemin={Math.round(domainMinYear)}
      aria-valuemax={Math.round(domainMaxYear)}
      aria-valuenow={Math.round(centerYear)}
      aria-valuetext={formatYearRange(
        Math.round(viewportStartYear),
        Math.round(viewportEndYear),
      )}
      onPointerDown={handleTrackPointerDown}
      onKeyDown={handleTrackKeyDown}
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
        style={thumbGeometry(
          viewportStartYear,
          viewportEndYear,
          domainMinYear,
          domainYears,
        )}
        onPointerDown={handleThumbPointerDown}
        onPointerMove={handleThumbPointerMove}
        onPointerUp={endThumbDrag}
        onPointerCancel={endThumbDrag}
        onLostPointerCapture={endThumbDrag}
      />
    </div>
  );
}
