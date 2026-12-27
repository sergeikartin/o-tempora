import * as d3 from 'd3';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { formatYearRange } from '../../shared/lib/date';
import { useMeasuredWidthPx } from '../../shared/lib/viewport';
import { m } from '../../shared/paraglide/messages.js';
import type { Conflict, Milestone, Person } from '../../shared/types';
import styles from './Minimap.module.css';
import {
  centuryStripTicks,
  computeDensityProfile,
  logScaleHeightPx,
} from './minimap';
import {
  buildXScale,
  FALLBACK_VIEWPORT_WIDTH_PX,
  REFERENCE_PIXELS_PER_YEAR,
} from './options';

// Enforced via CSS min-width on .viewportRect; the drag math needs the same
// floor to convert a pointer move into a scrollLeft delta.
const MIN_VIEWPORT_RECT_PX = 24;

// Keyboard step sizes for the slider (matches the 25-year zebra band & century cadence).
const SLIDER_STEP_YEARS = 25;
const SLIDER_PAGE_STEP_YEARS = 100;

// SVG viewBox space for the ridge: arbitrary units scaled to the track by
// preserveAspectRatio="none", so resizing never recomputes the path.
const RIDGE_VIEWBOX_HEIGHT = 100;
const RIDGE_BASELINE = RIDGE_VIEWBOX_HEIGHT / 2;

interface MinimapProps {
  // Already fame-filtered by the caller; the profile recomputes on every
  // fame-score change, so it reflects the visible entity set
  // (web/docs/adr/0004).
  people: Person[];
  conflicts: Conflict[];
  milestones: Milestone[];
  // Resolves an id set to its rows, with the same resolvers PeopleLane and
  // ConflictsMilestonesLane use (map-to-items.ts's computeRowAssignment), called
  // with the filtered ids so the depth matches what is stacked on canvas.
  personRowFor: (ids: string[]) => Map<string, number>;
  eventsRowFor: (ids: string[]) => Map<string, number>;
  // The live scroll geometry TimelineCanvas tracks, used only for the viewport
  // rectangle's ratio math, never for Row Depth (fixed Reference Scale).
  totalWidth: number;
  viewportWidthPx: number;
  scrollLeft: number;
  // Fired continuously while the viewport rect is dragged; applied instantly to
  // stay 1:1 with the pointer (see handleRectPointerMove).
  onScrollLeftChange: (scrollLeft: number) => void;
  // Fired once per track click-to-jump: a discrete target, so the caller glides
  // toward it.
  onScrollLeftJump: (scrollLeft: number) => void;
}

// An SVG area sparkline over the full pannable range, People's Row Depth
// mirrored above a center baseline against Conflicts+Milestones below
// (web/docs/adr/0004). A press on the track jumps the viewport there, dragging
// the translucent .viewportRect pans, and arrow/page/home/end keys step through
// time when the track slider is focused. A decorative century tick strip along
// the top edge never intercepts the track's or rect's handlers.
export function Minimap({
  people,
  conflicts,
  milestones,
  personRowFor,
  eventsRowFor,
  totalWidth,
  viewportWidthPx,
  scrollLeft,
  onScrollLeftChange,
  onScrollLeftJump,
}: MinimapProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const rectDragRef = useRef<{
    pointerId: number;
    pointerX: number;
    startScrollLeft: number;
    trackWidthPx: number;
  } | null>(null);
  const [isRectDragging, setIsRectDragging] = useState(false);

  useEffect(() => {
    if (!isRectDragging) return;
    function clearDragOnBlur() {
      rectDragRef.current = null;
      setIsRectDragging(false);
    }
    window.addEventListener('blur', clearDragOnBlur);
    return () => window.removeEventListener('blur', clearDragOnBlur);
  }, [isRectDragging]);

  // TimelineCanvas re-measures viewportWidthPx only on mount and zoom, so a
  // window resize leaves it stale while .track (CSS flex) resizes. The rect
  // ratio math tolerates that (re-derived from totalWidth each render), but
  // century-label thinning doesn't: a stale too-wide value would keep labels the
  // narrower strip can't fit, so it follows .track's real width.
  const measuredTrackWidthPx = useMeasuredWidthPx(trackRef);

  const effectiveViewportWidthPx =
    viewportWidthPx || FALLBACK_VIEWPORT_WIDTH_PX;
  const effectiveTrackWidthPx =
    measuredTrackWidthPx || effectiveViewportWidthPx;

  const [domainMinYear, domainMaxYear] = useMemo(
    () => buildXScale(REFERENCE_PIXELS_PER_YEAR).scale.domain() as number[],
    [],
  ) as [number, number];
  const domainYears = domainMaxYear - domainMinYear;

  // The fixed Reference Scale computeRowAssignment uses, not the live viewport
  // width: row gaps and label widths are fixed pixel quantities, so another
  // pixels-per-year packs differently and the depth shown would disagree with
  // the canvas (web/docs/adr/0004).
  const profile = useMemo(
    () =>
      computeDensityProfile(
        people,
        conflicts,
        milestones,
        REFERENCE_PIXELS_PER_YEAR,
        personRowFor,
        eventsRowFor,
      ),
    [people, conflicts, milestones, personRowFor, eventsRowFor],
  );
  const bucketCount = profile.years.length;
  const maxPeopleDepth = Math.max(1, ...profile.peopleDepth);
  const maxEventsDepth = Math.max(1, ...profile.eventsDepth);

  const centuryTicks = useMemo(
    () => centuryStripTicks(effectiveTrackWidthPx),
    [effectiveTrackWidthPx],
  );

  const { peoplePath, eventsPath } = useMemo(() => {
    const peopleArea = d3
      .area<number>()
      .x((_depth, i) => i)
      .y0(RIDGE_BASELINE)
      .y1(
        (depth) =>
          RIDGE_BASELINE -
          logScaleHeightPx(depth, maxPeopleDepth, RIDGE_BASELINE),
      )
      .curve(d3.curveMonotoneX);
    const eventsArea = d3
      .area<number>()
      .x((_depth, i) => i)
      .y0(RIDGE_BASELINE)
      .y1(
        (depth) =>
          RIDGE_BASELINE +
          logScaleHeightPx(depth, maxEventsDepth, RIDGE_BASELINE),
      )
      .curve(d3.curveMonotoneX);
    return {
      peoplePath: peopleArea(profile.peopleDepth) ?? '',
      eventsPath: eventsArea(profile.eventsDepth) ?? '',
    };
  }, [profile, maxPeopleDepth, maxEventsDepth]);

  const rectWidthRatio =
    totalWidth > 0 ? Math.min(effectiveViewportWidthPx / totalWidth, 1) : 1;
  const maxScrollLeftForRect = Math.max(
    totalWidth - effectiveViewportWidthPx,
    0,
  );
  const rectLeftRatio =
    maxScrollLeftForRect > 0
      ? (scrollLeft / maxScrollLeftForRect) * (1 - rectWidthRatio)
      : 0;

  const visibleStartRatio =
    totalWidth > 0 ? Math.min(1, Math.max(0, scrollLeft / totalWidth)) : 0;
  const visibleEndRatio =
    totalWidth > 0
      ? Math.min(
          1,
          Math.max(0, (scrollLeft + effectiveViewportWidthPx) / totalWidth),
        )
      : 1;
  const visibleStartYear = Math.round(
    domainMinYear + visibleStartRatio * domainYears,
  );
  const visibleEndYear = Math.round(
    domainMinYear + visibleEndRatio * domainYears,
  );
  const currentCenterYear = Math.round((visibleStartYear + visibleEndYear) / 2);

  function handleRectPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // Stops this press from reaching the track's click-to-jump (React events
    // bubble): a press on the rect drags it instead.
    event.stopPropagation();
    if (rectDragRef.current !== null) return;
    const track = trackRef.current;
    if (!track) return;
    rectDragRef.current = {
      pointerId: event.pointerId,
      pointerX: event.clientX,
      startScrollLeft: scrollLeft,
      trackWidthPx: track.clientWidth,
    };
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // no-op — pointer capture can throw for an already-inactive pointerId
    }
    setIsRectDragging(true);
  }

  function handleRectPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = rectDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const maxScrollLeft = Math.max(totalWidth - drag.trackWidthPx, 0);
    if (maxScrollLeft <= 0) return;
    // Same MIN_VIEWPORT_RECT_PX floor as the rect's CSS min-width, so a dragged
    // pixel maps to the scrollLeft distance the rendered rect width implies.
    const rectWidthPx = Math.max(
      MIN_VIEWPORT_RECT_PX,
      (drag.trackWidthPx / totalWidth) * drag.trackWidthPx,
    );
    const maxRectOffsetPx = Math.max(drag.trackWidthPx - rectWidthPx, 1);
    const deltaPx = event.clientX - drag.pointerX;
    const scrollLeftPerRectPx = maxScrollLeft / maxRectOffsetPx;
    onScrollLeftChange(
      Math.min(
        Math.max(drag.startScrollLeft + deltaPx * scrollLeftPerRectPx, 0),
        maxScrollLeft,
      ),
    );
  }

  function endRectDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = rectDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    rectDragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      // no-op — see handleRectPointerDown's comment
    }
    setIsRectDragging(false);
  }

  function handleTrackPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const clickRatio =
      rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0;
    const maxScrollLeft = Math.max(totalWidth - track.clientWidth, 0);
    onScrollLeftJump(
      Math.min(
        Math.max(clickRatio * totalWidth - track.clientWidth / 2, 0),
        maxScrollLeft,
      ),
    );
  }

  function handleTrackKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const pxPerYear = domainYears > 0 ? totalWidth / domainYears : 0;
    let target: number | null = null;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
        target = scrollLeft - SLIDER_STEP_YEARS * pxPerYear;
        break;
      case 'ArrowRight':
      case 'ArrowUp':
        target = scrollLeft + SLIDER_STEP_YEARS * pxPerYear;
        break;
      case 'PageDown':
        target = scrollLeft - SLIDER_PAGE_STEP_YEARS * pxPerYear;
        break;
      case 'PageUp':
        target = scrollLeft + SLIDER_PAGE_STEP_YEARS * pxPerYear;
        break;
      case 'Home':
        target = 0;
        break;
      case 'End':
        target = maxScrollLeftForRect;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    const clamped = Math.min(Math.max(target, 0), maxScrollLeftForRect);
    if (event.repeat) onScrollLeftChange(clamped);
    else onScrollLeftJump(clamped);
  }

  return (
    <div className={styles.wrapper}>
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
      <div
        ref={trackRef}
        className={styles.track}
        data-testid="minimap-track"
        role="slider"
        tabIndex={0}
        aria-label={m.minimapAriaLabel()}
        aria-valuemin={Math.round(domainMinYear)}
        aria-valuemax={Math.round(domainMaxYear)}
        aria-valuenow={currentCenterYear}
        aria-valuetext={formatYearRange(visibleStartYear, visibleEndYear)}
        onPointerDown={handleTrackPointerDown}
        onKeyDown={handleTrackKeyDown}
      >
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
        className={
          isRectDragging
            ? `${styles.viewportRect} ${styles.dragging}`
            : styles.viewportRect
        }
        data-testid="minimap-viewport-rect"
        style={{
          width: `${rectWidthRatio * 100}%`,
          left: `${rectLeftRatio * 100}%`,
        }}
        onPointerDown={handleRectPointerDown}
        onPointerMove={handleRectPointerMove}
        onPointerUp={endRectDrag}
        onPointerCancel={endRectDrag}
        onLostPointerCapture={endRectDrag}
      />
    </div>
  );
}
