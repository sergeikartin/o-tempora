import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import type { Person } from '../../shared/types';
import { Minimap } from './Minimap';
import { computeRowAssignment } from './map-to-items';

afterEach(cleanup);

function person(id: string, startYear: number, endYear: number): Person {
  return {
    id,
    slug: id,
    name: id,
    lifespan: { start: { year: startYear }, end: { year: endYear } },
    occupationDomain: 'humanities',
    regionTags: [],
    fameScore: 90,
    tagline: '',
  };
}

const emptyRowAssignment = computeRowAssignment([], [], []);

const defaultProps = {
  conflicts: [],
  milestones: [],
  personRowFor: emptyRowAssignment.personRowFor,
  eventsRowFor: emptyRowAssignment.eventsRowFor,
  totalWidth: 4000,
  viewportWidthPx: 800,
  scrollLeft: 1000,
  onScrollLeftChange: () => {},
  onScrollLeftJump: () => {},
};

test('renders a non-empty ridge path for a series with active entities, and a flat one for an empty series', () => {
  const people = [person('a', 1000, 1900), person('b', 1200, 2000)];
  const { getByTestId } = render(
    <Minimap
      {...defaultProps}
      people={people}
      personRowFor={computeRowAssignment(people, [], []).personRowFor}
    />,
  );
  const peopleArea = getByTestId('minimap-people-area');
  const eventsArea = getByTestId('minimap-events-area');
  expect(peopleArea.getAttribute('d')).toBeTruthy();
  expect(eventsArea.getAttribute('d')).toBeTruthy();
  // Distinct paths: the people series has real density, the (empty)
  // events series is a flat line along the baseline.
  expect(peopleArea.getAttribute('d')).not.toBe(eventsArea.getAttribute('d'));
});

test('a press on the track jumps the viewport toward the click position', () => {
  const onScrollLeftJump = vi.fn();
  const { getByTestId } = render(
    <Minimap
      {...defaultProps}
      people={[]}
      onScrollLeftJump={onScrollLeftJump}
    />,
  );
  const track = getByTestId('minimap-track');
  Object.defineProperty(track, 'clientWidth', {
    value: 200,
    configurable: true,
  });
  track.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      width: 200,
      height: 56,
      right: 200,
      bottom: 56,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;

  fireEvent.pointerDown(track, {
    pointerType: 'mouse',
    button: 0,
    clientX: 100,
    pointerId: 1,
  });

  // Click dead-center of the track jumps to center the full domain on that
  // point: clickRatio 0.5 * totalWidth(4000) - half the track width(100).
  expect(onScrollLeftJump).toHaveBeenCalledWith(1900);
});

test('dragging the viewport rect reports a scrollLeft delta proportional to the drag distance', () => {
  const onScrollLeftChange = vi.fn();
  const { getByTestId } = render(
    <Minimap
      {...defaultProps}
      people={[]}
      onScrollLeftChange={onScrollLeftChange}
    />,
  );
  const track = getByTestId('minimap-track');
  const rect = getByTestId('minimap-viewport-rect');
  Object.defineProperty(track, 'clientWidth', {
    value: 200,
    configurable: true,
  });

  fireEvent.pointerDown(rect, {
    pointerType: 'mouse',
    button: 0,
    clientX: 500,
    pointerId: 1,
  });
  fireEvent.pointerMove(rect, {
    pointerType: 'mouse',
    clientX: 510,
    pointerId: 1,
  });

  expect(onScrollLeftChange).toHaveBeenCalledTimes(1);
  const [reported] = onScrollLeftChange.mock.calls[0] as [number];
  // scrollLeft(1000) started well clear of both bounds, and the rect isn't
  // floor-clamped at this track/timeline ratio, so a rightward drag should
  // move scrollLeft up from its start.
  expect(reported).toBeGreaterThan(defaultProps.scrollLeft);
});

test("a press on the viewport rect does not also trigger the track's own click-to-jump", () => {
  const onScrollLeftChange = vi.fn();
  const { getByTestId } = render(
    <Minimap
      {...defaultProps}
      people={[]}
      onScrollLeftChange={onScrollLeftChange}
    />,
  );
  const track = getByTestId('minimap-track');
  const rect = getByTestId('minimap-viewport-rect');
  Object.defineProperty(track, 'clientWidth', {
    value: 200,
    configurable: true,
  });

  fireEvent.pointerDown(rect, {
    pointerType: 'mouse',
    button: 0,
    clientX: 500,
    pointerId: 1,
  });

  // Only the rect-drag handler's setup should have run — no jump call from
  // the track's own pointerdown handler.
  expect(onScrollLeftChange).not.toHaveBeenCalled();
});

test('renders century tick marks spanning the pannable domain, with uniformly spaced edge-aligned labels', () => {
  const { getByTestId } = render(
    <Minimap {...defaultProps} viewportWidthPx={1414} people={[]} />,
  );
  const strip = getByTestId('minimap-century-strip');
  const ticks = strip.querySelectorAll('[class*="centuryTick"]');
  // Dozens of centuries across the real PAN_MIN_YEAR-to-today domain — not
  // asserting an exact count, since PAN_MIN_YEAR and "today" both drift.
  expect(ticks.length).toBeGreaterThan(15);
  const labels = Array.from(
    strip.querySelectorAll<HTMLElement>('[class*="centuryLabel"]'),
  );
  expect(labels.length).toBeGreaterThan(0);
  expect(labels.length).toBeLessThan(ticks.length);
  expect(labels[0]?.textContent).toBe('800 BCE');
  expect(labels[0]?.getAttribute('data-align')).toBe('start');
  expect(labels.at(-1)?.textContent).toBe('2000');
  expect(labels.at(-1)?.getAttribute('data-align')).toBe('end');
});

test('hovering the track does not render a tooltip', () => {
  const people = [person('a', 1000, 1900)];
  const { getByTestId, queryByRole, queryByTestId } = render(
    <Minimap
      {...defaultProps}
      people={people}
      personRowFor={computeRowAssignment(people, [], []).personRowFor}
    />,
  );
  const track = getByTestId('minimap-track');
  track.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      width: 200,
      height: 56,
      right: 200,
      bottom: 56,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;

  fireEvent.pointerMove(track, {
    pointerType: 'mouse',
    clientX: 100,
    pointerId: 1,
  });

  expect(queryByRole('tooltip')).toBeNull();
  expect(queryByTestId('minimap-tooltip')).toBeNull();
});

test('exposes keyboard-operable slider semantics and steps on Arrow, Page, Home, and End keys', () => {
  const onScrollLeftJump = vi.fn();
  const { getByRole } = render(
    <Minimap
      {...defaultProps}
      people={[]}
      onScrollLeftJump={onScrollLeftJump}
    />,
  );
  const slider = getByRole('slider', { name: 'Timeline density minimap' });
  expect(slider.tabIndex).toBe(0);
  expect(slider.getAttribute('aria-valuemin')).toBeTruthy();
  expect(slider.getAttribute('aria-valuemax')).toBeTruthy();
  expect(slider.getAttribute('aria-valuenow')).toBeTruthy();
  expect(slider.getAttribute('aria-valuetext')).toBeTruthy();

  fireEvent.keyDown(slider, { key: 'ArrowRight' });
  const afterRight = onScrollLeftJump.mock.calls.at(-1)?.[0] as number;
  expect(afterRight).toBeGreaterThan(defaultProps.scrollLeft);

  fireEvent.keyDown(slider, { key: 'ArrowLeft' });
  const afterLeft = onScrollLeftJump.mock.calls.at(-1)?.[0] as number;
  expect(afterLeft).toBeLessThan(defaultProps.scrollLeft);

  fireEvent.keyDown(slider, { key: 'PageUp' });
  const afterPageUp = onScrollLeftJump.mock.calls.at(-1)?.[0] as number;
  expect(afterPageUp).toBeGreaterThan(afterRight);

  fireEvent.keyDown(slider, { key: 'PageDown' });
  const afterPageDown = onScrollLeftJump.mock.calls.at(-1)?.[0] as number;
  expect(afterPageDown).toBeLessThan(afterLeft);

  fireEvent.keyDown(slider, { key: 'Home' });
  expect(onScrollLeftJump.mock.calls.at(-1)?.[0]).toBe(0);

  fireEvent.keyDown(slider, { key: 'End' });
  expect(onScrollLeftJump.mock.calls.at(-1)?.[0]).toBe(
    defaultProps.totalWidth - defaultProps.viewportWidthPx,
  );
});

test('supports touch and pen pointers for track jump and viewport rect drag', () => {
  const onScrollLeftJump = vi.fn();
  const onScrollLeftChange = vi.fn();
  const { getByTestId } = render(
    <Minimap
      {...defaultProps}
      people={[]}
      onScrollLeftJump={onScrollLeftJump}
      onScrollLeftChange={onScrollLeftChange}
    />,
  );
  const track = getByTestId('minimap-track');
  const rect = getByTestId('minimap-viewport-rect');
  Object.defineProperty(track, 'clientWidth', {
    value: 200,
    configurable: true,
  });
  track.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      width: 200,
      height: 56,
      right: 200,
      bottom: 56,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;

  fireEvent.pointerDown(track, {
    pointerType: 'touch',
    clientX: 100,
    pointerId: 10,
  });
  expect(onScrollLeftJump).toHaveBeenCalledWith(1900);

  // Touch drag on viewport rect, ignoring a second finger mid-drag
  fireEvent.pointerDown(rect, {
    pointerType: 'touch',
    clientX: 100,
    pointerId: 11,
  });
  fireEvent.pointerDown(rect, {
    pointerType: 'touch',
    clientX: 150,
    pointerId: 12,
  });
  fireEvent.pointerMove(rect, {
    pointerType: 'touch',
    clientX: 180,
    pointerId: 12,
  });
  expect(onScrollLeftChange).not.toHaveBeenCalled();

  fireEvent.pointerMove(rect, {
    pointerType: 'touch',
    clientX: 115,
    pointerId: 11,
  });
  expect(onScrollLeftChange).toHaveBeenCalledTimes(1);

  // Interrupted by pointercancel -> subsequent drag still works
  fireEvent.pointerCancel(rect, { pointerType: 'touch', pointerId: 11 });
  onScrollLeftChange.mockClear();
  fireEvent.pointerMove(rect, {
    pointerType: 'touch',
    clientX: 130,
    pointerId: 11,
  });
  expect(onScrollLeftChange).not.toHaveBeenCalled();

  fireEvent.pointerDown(rect, {
    pointerType: 'pen',
    clientX: 100,
    pointerId: 13,
  });
  fireEvent.pointerMove(rect, {
    pointerType: 'pen',
    clientX: 110,
    pointerId: 13,
  });
  expect(onScrollLeftChange).toHaveBeenCalledTimes(1);
});
