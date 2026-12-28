// Reads a --motion-duration-* custom property once and caches it, since a
// per-call getComputedStyle read is a forced-reflow source once called from
// a per-frame/per-render code path. The cache is only invalidated when
// prefers-reduced-motion actually changes (global.css collapses every
// --motion-duration-* token to near-zero under that media query).
const durationCacheMs = new Map<string, number>();
let reducedMotionQuery: MediaQueryList | undefined;

export function invalidateDurationCache() {
  durationCacheMs.clear();
  reducedMotionQuery = undefined;
}

function parseCssDurationMs(raw: string): number {
  if (raw.endsWith('ms')) return Number.parseFloat(raw);
  if (raw.endsWith('s')) return Number.parseFloat(raw) * 1000;
  return 0;
}

// For motion that has no duration token to collapse (physics-driven inertia).
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'instant' : 'smooth';
}

export function scrollIntoViewRespectingMotion(
  element: Element | null | undefined,
  options: Omit<ScrollIntoViewOptions, 'behavior'> = { block: 'center' },
): void {
  element?.scrollIntoView?.({
    ...options,
    behavior: scrollBehavior(),
  });
}

export function motionDurationMs(token: string): number {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    !reducedMotionQuery
  ) {
    reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionQuery.addEventListener('change', invalidateDurationCache);
  }

  if (prefersReducedMotion()) return 0;

  const cached = durationCacheMs.get(token);
  if (cached !== undefined) return cached;

  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(token)
    .trim();
  const ms = parseCssDurationMs(raw);
  durationCacheMs.set(token, ms);
  return ms;
}
