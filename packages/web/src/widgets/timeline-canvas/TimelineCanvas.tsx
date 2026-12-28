import { easeCubicInOut } from 'd3-ease';
import { interpolateNumber } from 'd3-interpolate';
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  DEFAULT_VIEWPORT_START_YEAR,
  entityPageHref,
  LANE_CAPTION_GUTTER_PX,
  PAN_MIN_YEAR,
} from '../../shared/config';
import { centuryBoundaryForYear } from '../../shared/lib/date';
import {
  type ActiveFilters,
  ENTITY_TYPES,
  entitySpan,
  type SelectedEntityRef,
  spanYears,
  visibleConflicts,
  visibleMilestones,
  visiblePeople,
} from '../../shared/lib/entity';
import {
  motionDurationMs,
  prefersReducedMotion,
} from '../../shared/lib/motion';
import { trackEvent } from '../../shared/lib/track-event';
import { useIsMobileViewport } from '../../shared/lib/viewport';
import { m } from '../../shared/paraglide/messages.js';
import type { Conflict, Milestone, Person } from '../../shared/types';
import { LaneCaption, YearAxis, ZebraLayer } from '../../shared/ui';
import { ConflictsMilestonesLane } from './ConflictsMilestonesLane';
import { FocusRange } from './FocusRange';
import { Minimap } from './Minimap';
import { computeRowAssignment, LANE_LEFT_FADE_PX } from './map-to-items';
import {
  buildXScale,
  type DragSample,
  FALLBACK_VIEWPORT_WIDTH_PX,
  INERTIA_MIN_SPEED_PX_PER_MS,
  inertiaStep,
  keyPanStepPx,
  type LabelPinningHandle,
  releaseVelocityPxPerMs,
  VIEWPORT_BUFFER_RATIO,
  wheelDeltaPx,
} from './options';
import { PeopleLane } from './PeopleLane';
import { Scrubber } from './Scrubber';
import styles from './TimelineCanvas.module.css';

// Below this much total pointer movement, a mouse-drag counts as a click
// rather than a pan (see suppressNextClickRef).
const DRAG_CLICK_SUPPRESSION_PX = 4;

// A pan gesture fires many native 'scroll' events, so the 'pan' event is
// debounced: it fires this long after the last scroll event in a burst, once
// per gesture (docs/observability.md).
const PAN_TRACK_DEBOUNCE_MS = 500;

// Keyboard shortcuts defer to text fields, sliders, and form controls.
const KEY_OWNING_CONTROL =
  'input, textarea, select, fieldset, [contenteditable], [role="slider"]';

function isKeyOwningTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element && target.closest(KEY_OWNING_CONTROL) !== null
  );
}

function resolveEntityRef(
  target: EventTarget | null,
): SelectedEntityRef | null {
  if (!(target instanceof Element)) return null;
  const mark = target.closest<SVGElement>('[data-entity-id]');
  if (!mark) return null;
  const id = mark.getAttribute('data-entity-id');
  const entityTypeAttr = mark.getAttribute('data-entity-type');
  const entityType = ENTITY_TYPES.find(
    (candidate) => candidate === entityTypeAttr,
  );
  if (!id || !entityType) return null;
  return { id, entityType };
}

// Buckets a viewport-center year into its century so pan event data stays low-cardinality.
function periodBucket(year: number): string {
  return centuryBoundaryForYear(Math.round(year)).label;
}

// Omits marks whose span ends before the pannable domain starts so off-canvas
// labels (e.g. a point just left of MIN_YEAR) cannot bleed past x = 0.
function isWithinTimelineDomain(
  entity: Person | Conflict | Milestone,
): boolean {
  const span = entitySpan(entity);
  const { startYear, endYear } = spanYears(span);
  return span.isPoint
    ? startYear >= PAN_MIN_YEAR
    : endYear > PAN_MIN_YEAR || startYear >= PAN_MIN_YEAR;
}

export interface EraHighlight {
  ref: SelectedEntityRef;
  slug: string;
  name: string;
  startYear: number;
  endYear: number;
  isPoint: boolean;
  dateLabel: string;
  hasProfile: boolean;
}

interface TimelineCanvasProps {
  people: Person[];
  conflicts: Conflict[];
  milestones: Milestone[];
  filters: ActiveFilters;
  onClearFilters?: () => void;
  onEntityClick: (ref: SelectedEntityRef) => void;
  eraHighlight?: EraHighlight | null;
  onClearEra?: () => void;
}

const NO_IDS: readonly string[] = [];

export function TimelineCanvas({
  people,
  conflicts,
  milestones,
  filters,
  onClearFilters,
  onEntityClick,
  eraHighlight = null,
  onClearEra,
}: TimelineCanvasProps) {
  const isMobileViewport = useIsMobileViewport();
  // Defer the Minimap until idle so mobile hydration can switch from the desktop
  // snapshot before mounting a desktop-only control.
  const [isMinimapIdle, setIsMinimapIdle] = useState(false);
  useEffect(() => {
    const schedule =
      window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 0));
    const cancel = window.cancelIdleCallback ?? clearTimeout;
    const handle = schedule(() => setIsMinimapIdle(true));
    return () => cancel(handle);
  }, []);

  const scrollRef = useRef<HTMLDivElement>(null);
  const peopleLaneRef = useRef<HTMLElement>(null);
  const yearAxisViewportRef = useRef<HTMLDivElement>(null);
  const peopleLaneJumpIdRef = useRef<string | null>(null);
  const conflictsMilestonesLaneRef = useRef<HTMLElement>(null);
  const peopleLanePinRef = useRef<LabelPinningHandle>(null);
  const conflictsMilestonesLanePinRef = useRef<LabelPinningHandle>(null);

  const panAnimationFrameRef = useRef<number | null>(null);
  const panAnimationTargetRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (panAnimationFrameRef.current !== null)
        cancelAnimationFrame(panAnimationFrameRef.current);
    },
    [],
  );
  const cancelPanAnimation = useCallback(() => {
    if (panAnimationFrameRef.current !== null) {
      cancelAnimationFrame(panAnimationFrameRef.current);
      panAnimationFrameRef.current = null;
    }
    panAnimationTargetRef.current = null;
  }, []);

  // Mouse drag-to-pan state (touch gets native horizontal swipe scrolling).
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{
    pointerX: number;
    scrollLeft: number;
    moved: boolean;
  } | null>(null);
  const dragSamplesRef = useRef<DragSample[]>([]);
  const suppressNextClickRef = useRef(false);

  useEffect(() => {
    if (!isDragging) return;
    function clearDragOnBlur() {
      dragStartRef.current = null;
      dragSamplesRef.current = [];
      setIsDragging(false);
    }
    window.addEventListener('blur', clearDragOnBlur);
    return () => window.removeEventListener('blur', clearDragOnBlur);
  }, [isDragging]);

  // Fixed ~1-century desktop scale (no zoom).
  const { scale, totalWidth } = useMemo(() => buildXScale(), []);
  const totalWidthRef = useRef(totalWidth);
  totalWidthRef.current = totalWidth;
  const scaleRef = useRef(scale);
  scaleRef.current = scale;

  const [viewportWidthPx, setViewportWidthPx] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(() =>
    Math.max(0, scale(DEFAULT_VIEWPORT_START_YEAR)),
  );

  const updateHorizontalFades = useCallback((currentScrollLeft: number) => {
    const container = scrollRef.current;
    if (!container) return;
    const hasMoreLeft = String(currentScrollLeft > 1);
    const hasMoreRight = String(
      currentScrollLeft < totalWidthRef.current - container.clientWidth - 1,
    );
    for (const lane of [
      peopleLaneRef.current,
      yearAxisViewportRef.current,
      conflictsMilestonesLaneRef.current,
    ]) {
      if (!lane) continue;
      if (lane.dataset.hasMoreLeft !== hasMoreLeft)
        lane.dataset.hasMoreLeft = hasMoreLeft;
      if (lane.dataset.hasMoreRight !== hasMoreRight)
        lane.dataset.hasMoreRight = hasMoreRight;
    }
  }, []);

  const mirrorLaneScrollLeft = useCallback(
    (newScrollLeft: number) => {
      updateHorizontalFades(newScrollLeft);
      if (peopleLaneRef.current)
        peopleLaneRef.current.scrollLeft = newScrollLeft;
      if (yearAxisViewportRef.current)
        yearAxisViewportRef.current.scrollLeft = newScrollLeft;
      peopleLanePinRef.current?.pinLabelsToViewport(newScrollLeft);
      conflictsMilestonesLanePinRef.current?.pinLabelsToViewport(newScrollLeft);
      if (conflictsMilestonesLaneRef.current)
        conflictsMilestonesLaneRef.current.scrollLeft = newScrollLeft;
    },
    [updateHorizontalFades],
  );

  const syncScrollLeft = useCallback(
    (newScrollLeft: number) => {
      const container = scrollRef.current;
      if (!container) return;
      container.scrollLeft = newScrollLeft;
      mirrorLaneScrollLeft(container.scrollLeft);
    },
    [mirrorLaneScrollLeft],
  );

  const skipNextPanTrackRef = useRef(false);
  const panTrackTimeoutRef = useRef<number | null>(null);
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    let frame = 0;
    const onScroll = () => {
      if (skipNextPanTrackRef.current) {
        skipNextPanTrackRef.current = false;
        return;
      }
      if (panTrackTimeoutRef.current !== null) {
        window.clearTimeout(panTrackTimeoutRef.current);
      }
      panTrackTimeoutRef.current = window.setTimeout(() => {
        panTrackTimeoutRef.current = null;
        const centerYear = scaleRef.current.invert(
          container.scrollLeft + container.clientWidth / 2,
        );
        trackEvent('pan', { period: periodBucket(centerYear) });
      }, PAN_TRACK_DEBOUNCE_MS);
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setScrollLeft(container.scrollLeft);
        mirrorLaneScrollLeft(container.scrollLeft);
      });
    };
    container.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      container.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
      if (panTrackTimeoutRef.current !== null) {
        window.clearTimeout(panTrackTimeoutRef.current);
      }
    };
  }, [mirrorLaneScrollLeft]);

  useLayoutEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    updateHorizontalFades(container.scrollLeft);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (container.clientWidth > 0) {
        setViewportWidthPx(container.clientWidth);
        mirrorLaneScrollLeft(container.scrollLeft);
        setScrollLeft(container.scrollLeft);
      } else {
        updateHorizontalFades(container.scrollLeft);
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [updateHorizontalFades, mirrorLaneScrollLeft]);

  const effectiveViewportWidthPx =
    viewportWidthPx || FALLBACK_VIEWPORT_WIDTH_PX;
  const viewportBufferPx = effectiveViewportWidthPx * VIEWPORT_BUFFER_RATIO;
  const viewportStartYear = scale.invert(scrollLeft);
  const viewportEndYear = Math.min(
    scale.invert(scrollLeft + effectiveViewportWidthPx),
    scale.domain()[1] ?? Number.POSITIVE_INFINITY,
  );
  const viewportRange = useMemo(
    () => ({ startYear: viewportStartYear, endYear: viewportEndYear }),
    [viewportStartYear, viewportEndYear],
  );
  const visibleStartYear = scale.invert(scrollLeft - viewportBufferPx);
  const visibleEndYear = scale.invert(
    scrollLeft + effectiveViewportWidthPx + viewportBufferPx,
  );

  const filteredPeople = useMemo(
    () => visiblePeople(people, filters).filter(isWithinTimelineDomain),
    [people, filters],
  );
  const filteredConflicts = useMemo(
    () => visibleConflicts(conflicts, filters).filter(isWithinTimelineDomain),
    [conflicts, filters],
  );
  const filteredMilestones = useMemo(
    () => visibleMilestones(milestones, filters).filter(isWithinTimelineDomain),
    [milestones, filters],
  );
  const hasActiveFilters =
    filters.selectedDomains.length > 0 ||
    filters.selectedRegions.length > 0 ||
    filters.selectedConflictsMilestonesValues.length > 0;
  const showEmptyFilterState =
    hasActiveFilters &&
    filteredPeople.length === 0 &&
    filteredConflicts.length === 0 &&
    filteredMilestones.length === 0;

  const highlightedPersonIds = useMemo(
    () =>
      eraHighlight?.ref.entityType === 'person'
        ? [eraHighlight.ref.id]
        : NO_IDS,
    [eraHighlight],
  );
  const highlightedEventIds = useMemo(
    () =>
      eraHighlight && eraHighlight.ref.entityType !== 'person'
        ? [eraHighlight.ref.id]
        : NO_IDS,
    [eraHighlight],
  );

  const { personRowFor, eventsRowFor } = useMemo(
    () => computeRowAssignment(people, conflicts, milestones),
    [people, conflicts, milestones],
  );

  const scrollMarkToLaneCenter = useCallback((ref: SelectedEntityRef) => {
    const laneEl =
      ref.entityType === 'person'
        ? peopleLaneRef.current
        : conflictsMilestonesLaneRef.current;
    const mark = laneEl?.querySelector(`[data-entity-id="${ref.id}"]`);
    if (!laneEl || !mark) return;
    if (ref.entityType === 'person') peopleLaneJumpIdRef.current = ref.id;
    const laneRect = laneEl.getBoundingClientRect();
    const markRect = mark.getBoundingClientRect();
    const markTopWithinLane = markRect.top - laneRect.top + laneEl.scrollTop;
    laneEl.scrollTop =
      markTopWithinLane - laneEl.clientHeight / 2 + markRect.height / 2;
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: filteredPeople triggers re-pinning scroll whenever the visible item set changes
  useLayoutEffect(() => {
    const el = peopleLaneRef.current;
    if (!el) return;
    const updateScrollAffordance = () => {
      el.dataset.hasMoreAbove = String(el.scrollTop > 1);
    };
    const pinToBottom = () => {
      el.scrollTop = el.scrollHeight;
      updateScrollAffordance();
    };
    if (peopleLaneJumpIdRef.current) {
      scrollMarkToLaneCenter({
        entityType: 'person',
        id: peopleLaneJumpIdRef.current,
      });
      updateScrollAffordance();
    } else {
      pinToBottom();
    }
    el.addEventListener('scroll', updateScrollAffordance, { passive: true });
    if (typeof ResizeObserver === 'undefined') {
      return () => el.removeEventListener('scroll', updateScrollAffordance);
    }
    const svg = el.querySelector('svg');
    if (!svg) {
      return () => el.removeEventListener('scroll', updateScrollAffordance);
    }
    let frame = 0;
    let previousHeight: number | undefined;
    const observer = new ResizeObserver(([entry]) => {
      const height = entry?.contentRect.height;
      if (height === previousHeight) return;
      previousHeight = height;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const id = peopleLaneJumpIdRef.current;
        if (id) scrollMarkToLaneCenter({ entityType: 'person', id });
        else pinToBottom();
      });
    });
    observer.observe(svg);
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      el.removeEventListener('scroll', updateScrollAffordance);
    };
  }, [filteredPeople, scrollMarkToLaneCenter]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: filteredConflicts/filteredMilestones trigger resetting scroll whenever the visible item set changes
  useLayoutEffect(() => {
    const el = conflictsMilestonesLaneRef.current;
    if (!el) return;
    el.scrollTop = 0;
    const updateScrollAffordance = () => {
      el.dataset.hasMoreBelow = String(
        el.scrollTop + el.clientHeight < el.scrollHeight - 1,
      );
    };
    updateScrollAffordance();
    el.addEventListener('scroll', updateScrollAffordance, { passive: true });
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(updateScrollAffordance);
    observer?.observe(el);
    const svg = el.querySelector('svg');
    if (svg) observer?.observe(svg);
    return () => {
      observer?.disconnect();
      el.removeEventListener('scroll', updateScrollAffordance);
    };
  }, [filteredConflicts, filteredMilestones]);

  // Initial mount positioning (~1740–1860).
  const hasMarkedInitialRenderRef = useRef(false);
  useLayoutEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const clientWidthPx = container.clientWidth;
    setViewportWidthPx(clientWidthPx);
    skipNextPanTrackRef.current = true;
    const targetScrollLeft = scale(DEFAULT_VIEWPORT_START_YEAR);
    const nextScrollLeft = Math.max(
      0,
      Math.min(targetScrollLeft, totalWidthRef.current - clientWidthPx),
    );
    syncScrollLeft(nextScrollLeft);
    setScrollLeft(nextScrollLeft);
    if (!hasMarkedInitialRenderRef.current) {
      hasMarkedInitialRenderRef.current = true;
      performance.mark('timeline-initial-render');
    }
  }, [scale, syncScrollLeft]);

  // Era-lens framing (`/timeline/?e=<slug>`): center horizontally on the
  // subject's midpoint at the fixed scale, and center vertically if in People.
  const centeredEraSlugRef = useRef<string | null>(null);
  useEffect(() => {
    if (!eraHighlight) {
      centeredEraSlugRef.current = null;
      peopleLaneJumpIdRef.current = null;
      return;
    }
    if (centeredEraSlugRef.current === eraHighlight.slug) return;
    centeredEraSlugRef.current = eraHighlight.slug;

    const container = scrollRef.current;
    if (!container) return;
    const width = container.clientWidth || FALLBACK_VIEWPORT_WIDTH_PX;
    const centerYear = (eraHighlight.startYear + eraHighlight.endYear) / 2;
    const maxScrollLeft = Math.max(totalWidthRef.current - width, 0);
    const target = Math.min(
      Math.max(scale(centerYear) - width / 2, 0),
      maxScrollLeft,
    );
    skipNextPanTrackRef.current = true;
    syncScrollLeft(target);
    setScrollLeft(target);

    if (eraHighlight.ref.entityType === 'person') {
      scrollMarkToLaneCenter(eraHighlight.ref);
    }
  }, [eraHighlight, scale, syncScrollLeft, scrollMarkToLaneCenter]);

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const container = scrollRef.current;
    if (!container) return;
    cancelPanAnimation();
    dragStartRef.current = {
      pointerX: event.clientX,
      scrollLeft: container.scrollLeft,
      moved: false,
    };
    dragSamplesRef.current = [{ timeMs: event.timeStamp, x: event.clientX }];
    try {
      container.setPointerCapture?.(event.pointerId);
    } catch {
      // no-op — jsdom lacks pointer capture
    }
    setIsDragging(true);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') return;
    const drag = dragStartRef.current;
    const container = scrollRef.current;
    if (!drag || !container) return;
    const totalOffset = event.clientX - drag.pointerX;
    if (Math.abs(totalOffset) > DRAG_CLICK_SUPPRESSION_PX) {
      drag.moved = true;
    }
    dragSamplesRef.current.push({ timeMs: event.timeStamp, x: event.clientX });
    syncScrollLeft(drag.scrollLeft - totalOffset);
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') return;
    const drag = dragStartRef.current;
    if (!drag) return;
    dragStartRef.current = null;
    if (drag.moved) suppressNextClickRef.current = true;
    try {
      scrollRef.current?.releasePointerCapture?.(event.pointerId);
    } catch {
      // no-op
    }
    setIsDragging(false);
    if (drag.moved && event.type === 'pointerup') {
      startInertia(
        -releaseVelocityPxPerMs(dragSamplesRef.current, event.timeStamp),
      );
    }
    dragSamplesRef.current = [];
  }

  function startInertia(initialVelocityPxPerMs: number) {
    const container = scrollRef.current;
    if (!container || prefersReducedMotion()) return;
    if (Math.abs(initialVelocityPxPerMs) < INERTIA_MIN_SPEED_PX_PER_MS) return;
    cancelPanAnimation();
    let velocityPxPerMs = initialVelocityPxPerMs;
    let position = container.scrollLeft;
    let previousTimeMs: number | null = null;

    function tick(nowMs: number) {
      const el = scrollRef.current;
      if (!el) return;
      const dtMs = previousTimeMs === null ? 0 : nowMs - previousTimeMs;
      previousTimeMs = nowMs;
      const step = inertiaStep(velocityPxPerMs, dtMs);
      const maxScrollLeft = Math.max(totalWidthRef.current - el.clientWidth, 0);
      position = Math.min(
        Math.max(position + step.distancePx, 0),
        maxScrollLeft,
      );
      velocityPxPerMs = step.velocityPxPerMs;
      syncScrollLeft(position);
      const hitBound = position === 0 || position === maxScrollLeft;
      if (hitBound || Math.abs(velocityPxPerMs) < INERTIA_MIN_SPEED_PX_PER_MS) {
        panAnimationFrameRef.current = null;
        return;
      }
      panAnimationFrameRef.current = requestAnimationFrame(tick);
    }

    panAnimationFrameRef.current = requestAnimationFrame(tick);
  }

  function handleScrollLeftChange(newScrollLeft: number) {
    cancelPanAnimation();
    syncScrollLeft(newScrollLeft);
  }

  function handleTrackJump(targetScrollLeft: number) {
    const container = scrollRef.current;
    if (!container) return;
    cancelPanAnimation();
    panAnimationTargetRef.current = targetScrollLeft;
    const startScrollLeft = container.scrollLeft;
    const durationMs = motionDurationMs('--motion-duration-base');
    if (durationMs <= 0) {
      panAnimationTargetRef.current = null;
      syncScrollLeft(targetScrollLeft);
      return;
    }
    const interpolateScrollLeft = interpolateNumber(
      startScrollLeft,
      targetScrollLeft,
    );
    let startTimeMs: number | null = null;

    function tick(nowMs: number) {
      if (startTimeMs === null) startTimeMs = nowMs;
      const elapsedMs = nowMs - startTimeMs;
      const t = Math.min(1, elapsedMs / durationMs);
      syncScrollLeft(interpolateScrollLeft(easeCubicInOut(t)));

      if (t < 1) {
        panAnimationFrameRef.current = requestAnimationFrame(tick);
        return;
      }
      panAnimationFrameRef.current = null;
      panAnimationTargetRef.current = null;
    }

    panAnimationFrameRef.current = requestAnimationFrame(tick);
  }

  function scrollLeftForCenterYear(centerYear: number): number | null {
    const container = scrollRef.current;
    if (!container) return null;
    const widthPx = container.clientWidth || FALLBACK_VIEWPORT_WIDTH_PX;
    const maxScrollLeft = Math.max(totalWidthRef.current - widthPx, 0);
    return Math.min(
      Math.max(scale(centerYear) - widthPx / 2, 0),
      maxScrollLeft,
    );
  }

  function handleSeekCenterYear(centerYear: number) {
    const target = scrollLeftForCenterYear(centerYear);
    if (target !== null) handleScrollLeftChange(target);
  }

  function handleJumpCenterYear(centerYear: number) {
    const target = scrollLeftForCenterYear(centerYear);
    if (target !== null) handleTrackJump(target);
  }

  // Delegated click, keyboard activation, and focus scroll-into-view across all lanes.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    function handleClick(event: MouseEvent) {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      const hit =
        document.elementFromPoint?.(event.clientX, event.clientY) ??
        event.target;
      const ref = resolveEntityRef(hit);
      if (!ref) return;
      onEntityClick(ref);
    }

    function handleMarkKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const ref = resolveEntityRef(event.target);
      if (!ref) return;
      event.preventDefault();
      onEntityClick(ref);
    }

    function handleMarkFocusIn(event: FocusEvent) {
      if (!container || !(event.target instanceof Element)) return;
      const mark = event.target.closest<SVGGElement>(
        '.d3-person, .d3-range, .d3-point-group',
      );
      if (!mark) return;
      const laneEl = mark.closest<HTMLElement>('section');
      const hit = mark.querySelector<SVGRectElement>('.d3-hit');
      if (hit) {
        const hitX = Number(hit.getAttribute('x'));
        const hitWidth = Number(hit.getAttribute('width'));
        const clientWidth = container.clientWidth;
        if (
          Number.isFinite(hitX) &&
          Number.isFinite(hitWidth) &&
          clientWidth > 0
        ) {
          const viewLeft = container.scrollLeft + LANE_CAPTION_GUTTER_PX + 8;
          const viewRight = container.scrollLeft + clientWidth - 16;
          const markRight = hitX + hitWidth;
          const isOffscreenLeft = hitX < viewLeft && markRight < viewLeft + 40;
          const isOffscreenRight = hitX > viewRight - 40;
          if (isOffscreenLeft || isOffscreenRight) {
            const desired =
              hitWidth > clientWidth - LANE_CAPTION_GUTTER_PX - 32
                ? hitX - LANE_CAPTION_GUTTER_PX - 24
                : hitX + hitWidth / 2 - clientWidth / 2;
            const maxScrollLeft = Math.max(
              totalWidthRef.current - clientWidth,
              0,
            );
            const target = Math.min(Math.max(desired, 0), maxScrollLeft);
            cancelPanAnimation();
            syncScrollLeft(target);
            setScrollLeft(target);
          } else if (laneEl && laneEl.scrollLeft !== container.scrollLeft) {
            laneEl.scrollLeft = container.scrollLeft;
          }
        }
      }
      if (laneEl) {
        const laneRect = laneEl.getBoundingClientRect();
        const markRect = mark.getBoundingClientRect();
        if (laneRect.height > 0 && markRect.height > 0) {
          if (
            markRect.top < laneRect.top + 8 ||
            markRect.bottom > laneRect.bottom - 8
          ) {
            const markTopWithinLane =
              markRect.top - laneRect.top + laneEl.scrollTop;
            laneEl.scrollTop = Math.max(
              0,
              markTopWithinLane - laneEl.clientHeight / 2 + markRect.height / 2,
            );
          }
        }
      }
    }

    container.addEventListener('click', handleClick);
    container.addEventListener('keydown', handleMarkKeyDown);
    container.addEventListener('focusin', handleMarkFocusIn);
    return () => {
      container.removeEventListener('click', handleClick);
      container.removeEventListener('keydown', handleMarkKeyDown);
      container.removeEventListener('focusin', handleMarkFocusIn);
    };
  }, [onEntityClick, cancelPanAnimation, syncScrollLeft]);

  function clampedScrollLeft(target: number): number {
    const container = scrollRef.current;
    const maxScrollLeft = Math.max(
      totalWidthRef.current - (container?.clientWidth ?? 0),
      0,
    );
    return Math.min(Math.max(target, 0), maxScrollLeft);
  }

  function panBy(deltaPx: number) {
    const container = scrollRef.current;
    if (!container) return;
    syncScrollLeft(clampedScrollLeft(container.scrollLeft + deltaPx));
  }

  // Shift+wheel pans horizontally; plain wheel scrolls lane rows vertically.
  function handleWheel(event: WheelEvent) {
    const container = scrollRef.current;
    if (!container) return;
    if (!event.shiftKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const delta =
      Math.abs(event.deltaX) > Math.abs(event.deltaY)
        ? event.deltaX
        : event.deltaY;
    cancelPanAnimation();
    panBy(wheelDeltaPx(delta, event.deltaMode, container.clientWidth));
  }

  // ←/→ pan by a tenth of the viewport (half with Shift).
  function handleKeyDown(event: KeyboardEvent) {
    const container = scrollRef.current;
    if (!container || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isKeyOwningTarget(event.target)) return;
    if (document.querySelector('[aria-modal="true"]')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      const stepPx =
        direction * keyPanStepPx(container.clientWidth, event.shiftKey);
      const target = clampedScrollLeft(
        (panAnimationTargetRef.current ?? container.scrollLeft) + stepPx,
      );
      if (event.repeat) {
        cancelPanAnimation();
        syncScrollLeft(target);
      } else {
        handleTrackJump(target);
      }
    }
  }

  const navigationHandlersRef = useRef({
    wheel: handleWheel,
    keyDown: handleKeyDown,
  });
  navigationHandlersRef.current = {
    wheel: handleWheel,
    keyDown: handleKeyDown,
  };
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const onWheel = (event: WheelEvent) =>
      navigationHandlersRef.current.wheel(event);
    const onKeyDown = (event: KeyboardEvent) =>
      navigationHandlersRef.current.keyDown(event);
    container.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('keydown', onKeyDown);
    return () => {
      container.removeEventListener('wheel', onWheel);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const eraStartX = eraHighlight ? scale(eraHighlight.startYear) : 0;
  const eraEndX = eraHighlight ? scale(eraHighlight.endYear) : 0;

  return (
    <div
      className={styles.wrapper}
      style={
        {
          '--lane-caption-gutter': `${LANE_CAPTION_GUTTER_PX}px`,
          '--lane-left-fade': `${LANE_LEFT_FADE_PX}px`,
        } as CSSProperties
      }
    >
      <div className={styles.headerStrip}>
        <FocusRange startYear={viewportStartYear} endYear={viewportEndYear} />
        {eraHighlight && (
          <aside
            className={styles.eraBanner}
            aria-label={m.eraBannerAriaLabel()}
            data-era-banner
          >
            <span className={styles.eraBannerLabel}>
              {eraHighlight.isPoint
                ? m.eraBannerPoint({
                    name: eraHighlight.name,
                    date: eraHighlight.dateLabel,
                  })
                : m.eraBannerPeriod({ name: eraHighlight.name })}
            </span>
            <a
              className={styles.eraBannerLink}
              href={entityPageHref({
                slug: eraHighlight.slug,
                hasProfile: eraHighlight.hasProfile ? true : undefined,
              })}
            >
              {eraHighlight.hasProfile
                ? m.eraBannerBackProfile()
                : m.eraBannerBackOverview()}
            </a>
            {onClearEra && (
              <button
                type="button"
                className={styles.eraBannerClear}
                onClick={onClearEra}
              >
                {m.eraBannerClear()}
              </button>
            )}
          </aside>
        )}
      </div>

      {/* The slot is in the prerender too and hidden by CSS above the mobile
          breakpoint, so the Scrubber's mount doesn't shift the layout. */}
      <div className={styles.scrubberSlot}>
        {isMobileViewport && (
          <Scrubber
            viewportRange={viewportRange}
            onSeekCenterYear={handleSeekCenterYear}
            onJumpCenterYear={handleJumpCenterYear}
          />
        )}
      </div>

      <div className={styles.canvasArea}>
        <div
          ref={scrollRef}
          className={
            isDragging
              ? `${styles.scrollContainer} ${styles.dragging}`
              : styles.scrollContainer
          }
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
        >
          <div
            className={styles.scrollWidthTrack}
            style={{ width: totalWidth }}
            aria-hidden="true"
          />
          <ZebraLayer xScale={scale} />
          {eraHighlight && (
            <div
              className={styles.eraOverlay}
              style={{ width: totalWidth }}
              aria-hidden="true"
            >
              {eraHighlight.isPoint ? (
                <div
                  className={styles.eraPointLine}
                  data-era-highlight="point"
                  style={{ left: eraStartX }}
                />
              ) : (
                <>
                  <div
                    className={styles.eraBand}
                    data-era-highlight="band"
                    style={{
                      left: eraStartX,
                      width: Math.max(2, eraEndX - eraStartX),
                    }}
                  />
                  <div
                    className={styles.eraBound}
                    data-era-bound="start"
                    style={{ left: eraStartX }}
                  />
                  <div
                    className={styles.eraBound}
                    data-era-bound="end"
                    style={{ left: eraEndX }}
                  />
                </>
              )}
            </div>
          )}
          <section
            ref={peopleLaneRef}
            className={styles.peopleLane}
            // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be keyboard-focusable so its rows can be scrolled without a pointer
            tabIndex={0}
            aria-label={m.peopleHeading()}
          >
            <LaneCaption label={m.peopleHeading()} positioning="sticky" />
            <PeopleLane
              ref={peopleLanePinRef}
              people={filteredPeople}
              xScale={scale}
              personRowFor={personRowFor}
              selectedIds={highlightedPersonIds}
            />
          </section>
          <div ref={yearAxisViewportRef} className={styles.axisViewport}>
            <div className={styles.yearAxis} style={{ width: totalWidth }}>
              <YearAxis
                xScale={scale}
                visibleStartYear={visibleStartYear}
                visibleEndYear={visibleEndYear}
              />
            </div>
          </div>
          <section
            ref={conflictsMilestonesLaneRef}
            className={styles.conflictsMilestonesLane}
            // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be keyboard-focusable so its rows can be scrolled without a pointer
            tabIndex={0}
            aria-label={m.conflictsMilestonesHeading()}
          >
            <LaneCaption
              label={m.conflictsMilestonesHeading()}
              positioning="sticky"
            />
            <ConflictsMilestonesLane
              ref={conflictsMilestonesLanePinRef}
              conflicts={filteredConflicts}
              milestones={filteredMilestones}
              xScale={scale}
              eventsRowFor={eventsRowFor}
              selectedIds={highlightedEventIds}
            />
          </section>
        </div>
        {showEmptyFilterState && (
          <div className={styles.emptyOverlay}>
            <div
              className={styles.emptyCard}
              role="status"
              data-empty-filter-state
            >
              <p className={styles.emptyTitle}>
                {m.timelineEmptyFiltersHeading()}
              </p>
              <p className={styles.emptyBody}>{m.timelineEmptyFiltersBody()}</p>
              {onClearFilters && (
                <button
                  type="button"
                  className={styles.emptyClearButton}
                  onClick={onClearFilters}
                >
                  {m.timelineClearFilters()}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      {!isMobileViewport &&
        (isMinimapIdle ? (
          <Minimap
            people={filteredPeople}
            conflicts={filteredConflicts}
            milestones={filteredMilestones}
            personRowFor={personRowFor}
            eventsRowFor={eventsRowFor}
            viewportRange={viewportRange}
            onSeekCenterYear={handleSeekCenterYear}
            onJumpCenterYear={handleJumpCenterYear}
          />
        ) : (
          <div className={styles.minimapPlaceholder} aria-hidden="true" />
        ))}
    </div>
  );
}
