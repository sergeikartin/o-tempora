import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { formatYearRange } from '../../shared/lib/date';
import { useMeasuredWidthPx } from '../../shared/lib/viewport';
import { type CenturyStripTick, centuryStripTicks } from './minimap';
import { buildXScale } from './options';

// Keyboard step sizes for the slider (matches the 25-year zebra band & century cadence).
const SLIDER_STEP_YEARS = 25;
const SLIDER_PAGE_STEP_YEARS = 100;

export interface ViewportRange {
  startYear: number;
  endYear: number;
}

export interface TimelineRangeSliderProps {
  viewportRange: ViewportRange;
  // Fired continuously while the thumb is dragged or a key is held; applied
  // instantly so the canvas tracks 1:1.
  onSeekCenterYear: (centerYear: number) => void;
  // Fired once per track tap/click or discrete key press; the canvas eases
  // smoothly toward the target year.
  onJumpCenterYear: (centerYear: number) => void;
}

interface UseTimelineRangeSliderOptions extends TimelineRangeSliderProps {
  ariaLabel: string;
  fallbackTrackWidthPx: number;
  minThumbWidthPx: number;
}

export interface TimelineRangeSliderState {
  trackRef: RefObject<HTMLDivElement | null>;
  centuryTicks: CenturyStripTick[];
  isDragging: boolean;
  trackProps: {
    role: 'slider';
    tabIndex: 0;
    'aria-label': string;
    'aria-valuemin': number;
    'aria-valuemax': number;
    'aria-valuenow': number;
    'aria-valuetext': string;
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void;
  };
  thumbProps: {
    style: CSSProperties;
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onLostPointerCapture: (event: ReactPointerEvent<HTMLDivElement>) => void;
  };
}

function thumbGeometry(
  startYear: number,
  endYear: number,
  domainMinYear: number,
  domainYears: number,
  minThumbWidthPx: number,
): CSSProperties {
  const widthRatio =
    domainYears > 0
      ? Math.min(Math.max((endYear - startYear) / domainYears, 0), 1)
      : 1;
  const centerRatio =
    domainYears > 0
      ? Math.min(
          1,
          Math.max(
            0,
            ((startYear + endYear) / 2 - domainMinYear) / domainYears,
          ),
        )
      : 0.5;
  const halfMinPx = minThumbWidthPx / 2;
  return {
    width: `max(${widthRatio * 100}%, ${minThumbWidthPx}px)`,
    left: `clamp(${halfMinPx}px, ${centerRatio * 100}%, calc(100% - ${halfMinPx}px))`,
  };
}

// Shared year-based range-slider behavior for the desktop Minimap and phone
// Scrubber: fixed Reference Scale domain, measured century ticks, pointer
// capture with single-pointer lock and blur cleanup, and keyboard stepping.
export function useTimelineRangeSlider({
  viewportRange,
  onSeekCenterYear,
  onJumpCenterYear,
  ariaLabel,
  fallbackTrackWidthPx,
  minThumbWidthPx,
}: UseTimelineRangeSliderOptions): TimelineRangeSliderState {
  const trackRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef(viewportRange);
  viewportRef.current = viewportRange;

  const grabRef = useRef<{
    pointerId: number;
    startClientX: number;
    startCenterYear: number;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!isDragging) return;
    function clearDragOnBlur() {
      grabRef.current = null;
      setIsDragging(false);
    }
    window.addEventListener('blur', clearDragOnBlur);
    return () => window.removeEventListener('blur', clearDragOnBlur);
  }, [isDragging]);

  const [domainMinYear, domainMaxYear] = useMemo(
    () => buildXScale().scale.domain() as number[],
    [],
  ) as [number, number];
  const domainYears = domainMaxYear - domainMinYear;

  const measuredTrackWidthPx = useMeasuredWidthPx(trackRef);
  const centuryTicks = useMemo(
    () => centuryStripTicks(measuredTrackWidthPx || fallbackTrackWidthPx),
    [measuredTrackWidthPx, fallbackTrackWidthPx],
  );

  const { startYear, endYear } = viewportRange;
  const centerYear = (startYear + endYear) / 2;

  function clampYear(year: number): number {
    return Math.min(Math.max(year, domainMinYear), domainMaxYear);
  }

  function measureTrack(): { left: number; width: number } | null {
    const track = trackRef.current;
    if (!track) return null;
    const rect = track.getBoundingClientRect();
    const width = rect.width > 0 ? rect.width : track.clientWidth;
    if (width <= 0) return null;
    return { left: rect.left, width };
  }

  function handleTrackPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const track = measureTrack();
    if (!track) return;
    const ratio = Math.min(
      1,
      Math.max(0, (event.clientX - track.left) / track.width),
    );
    onJumpCenterYear(domainMinYear + ratio * domainYears);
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
    const clamped = clampYear(targetYear);
    if (event.repeat) onSeekCenterYear(clamped);
    else onJumpCenterYear(clamped);
  }

  function handleThumbPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // Stops this press from reaching the track's click-to-jump handler.
    event.stopPropagation();
    if (grabRef.current !== null) return;
    const { startYear: liveStart, endYear: liveEnd } = viewportRef.current;
    grabRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startCenterYear: (liveStart + liveEnd) / 2,
    };
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // no-op — pointer capture can throw for an already-inactive pointerId
    }
    setIsDragging(true);
  }

  function handleThumbPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const grab = grabRef.current;
    if (!grab || grab.pointerId !== event.pointerId) return;
    const track = measureTrack();
    if (!track) return;
    const deltaYears =
      ((event.clientX - grab.startClientX) / track.width) * domainYears;
    onSeekCenterYear(clampYear(grab.startCenterYear + deltaYears));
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
    setIsDragging(false);
  }

  return {
    trackRef,
    centuryTicks,
    isDragging,
    trackProps: {
      role: 'slider',
      tabIndex: 0,
      'aria-label': ariaLabel,
      'aria-valuemin': Math.round(domainMinYear),
      'aria-valuemax': Math.round(domainMaxYear),
      'aria-valuenow': Math.round(centerYear),
      'aria-valuetext': formatYearRange(
        Math.round(startYear),
        Math.round(endYear),
      ),
      onPointerDown: handleTrackPointerDown,
      onKeyDown: handleTrackKeyDown,
    },
    thumbProps: {
      style: thumbGeometry(
        startYear,
        endYear,
        domainMinYear,
        domainYears,
        minThumbWidthPx,
      ),
      onPointerDown: handleThumbPointerDown,
      onPointerMove: handleThumbPointerMove,
      onPointerUp: endThumbDrag,
      onPointerCancel: endThumbDrag,
      onLostPointerCapture: endThumbDrag,
    },
  };
}
