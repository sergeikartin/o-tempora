import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import type { Person } from '../../shared/types';
import { Minimap } from './Minimap';
import { computeRowAssignment } from './map-to-items';
import { buildXScale } from './options';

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

const [domainMinYear = 0, domainMaxYear = 0] = buildXScale().scale.domain();
const domainYears = domainMaxYear - domainMinYear;

const emptyRowAssignment = computeRowAssignment([], []);

const defaultProps = {
  events: [],
  personRowFor: emptyRowAssignment.personRowFor,
  eventsRowFor: emptyRowAssignment.eventsRowFor,
  viewportRange: { startYear: 1740, endYear: 1860 },
  onSeekCenterYear: () => {},
  onJumpCenterYear: () => {},
};

test('renders a non-empty ridge path for a series with active entities, and a flat one for an empty series', () => {
  const people = [person('a', 1000, 1900), person('b', 1200, 2000)];
  const { getByTestId } = render(
    <Minimap
      {...defaultProps}
      people={people}
      personRowFor={computeRowAssignment(people, []).personRowFor}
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

test('a press on the track jumps the viewport to the year under the click position', () => {
  const onJumpCenterYear = vi.fn();
  const { getByTestId } = render(
    <Minimap
      {...defaultProps}
      people={[]}
      onJumpCenterYear={onJumpCenterYear}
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

  fireEvent.pointerDown(track, {
    pointerType: 'mouse',
    button: 0,
    clientX: 100,
    pointerId: 1,
  });

  expect(onJumpCenterYear).toHaveBeenCalledWith(
    domainMinYear + domainYears / 2,
  );
});

test('dragging the viewport rect reports a center-year delta proportional to the drag distance', () => {
  const onSeekCenterYear = vi.fn();
  const { getByTestId } = render(
    <Minimap
      {...defaultProps}
      people={[]}
      onSeekCenterYear={onSeekCenterYear}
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
    clientX: 100,
    pointerId: 1,
  });
  fireEvent.pointerMove(rect, {
    pointerType: 'mouse',
    clientX: 110,
    pointerId: 1,
  });

  expect(onSeekCenterYear).toHaveBeenCalledTimes(1);
  expect(onSeekCenterYear.mock.calls[0]?.[0]).toBeCloseTo(
    1800 + (10 / 200) * domainYears,
    6,
  );
});

test("a press on the viewport rect does not also trigger the track's own click-to-jump", () => {
  const onSeekCenterYear = vi.fn();
  const onJumpCenterYear = vi.fn();
  const { getByTestId } = render(
    <Minimap
      {...defaultProps}
      people={[]}
      onSeekCenterYear={onSeekCenterYear}
      onJumpCenterYear={onJumpCenterYear}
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
    clientX: 100,
    pointerId: 1,
  });

  expect(onSeekCenterYear).not.toHaveBeenCalled();
  expect(onJumpCenterYear).not.toHaveBeenCalled();
});

test('renders century tick marks below the ridge spanning the pannable domain, with uniformly spaced labels', () => {
  const { getByTestId } = render(<Minimap {...defaultProps} people={[]} />);
  const ridge = getByTestId('minimap-ridge');
  const strip = getByTestId('minimap-century-strip');
  expect(
    ridge.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  const ticks = strip.querySelectorAll('[class*="centuryTick"]');
  // Dozens of centuries across the real PAN_MIN_YEAR-to-today domain — not
  // asserting an exact count, since PAN_MIN_YEAR and "today" both drift.
  expect(ticks.length).toBeGreaterThan(15);
  const labels = Array.from(
    strip.querySelectorAll<HTMLElement>('[class*="centuryLabel"]'),
  );
  expect(labels.length).toBeGreaterThan(0);
  expect(labels.length).toBeLessThan(ticks.length);
  expect(labels.map((el) => el.textContent)).toEqual([
    '600 BCE',
    '300 BCE',
    '1',
    '300',
    '600',
    '900',
    '1200',
    '1500',
    '1800',
  ]);
});

test('hovering the track does not render a tooltip', () => {
  const people = [person('a', 1000, 1900)];
  const { getByTestId, queryByRole, queryByTestId } = render(
    <Minimap
      {...defaultProps}
      people={people}
      personRowFor={computeRowAssignment(people, []).personRowFor}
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
  const onJumpCenterYear = vi.fn();
  const { getByRole } = render(
    <Minimap
      {...defaultProps}
      people={[]}
      onJumpCenterYear={onJumpCenterYear}
    />,
  );
  const slider = getByRole('slider', { name: 'Timeline density minimap' });
  expect(slider.tabIndex).toBe(0);
  expect(slider.getAttribute('aria-valuemin')).toBe(
    String(Math.round(domainMinYear)),
  );
  expect(slider.getAttribute('aria-valuemax')).toBe(
    String(Math.round(domainMaxYear)),
  );
  expect(slider.getAttribute('aria-valuenow')).toBe('1800');
  expect(slider.getAttribute('aria-valuetext')).toBe('1740 – 1860');

  fireEvent.keyDown(slider, { key: 'ArrowRight' });
  expect(onJumpCenterYear).toHaveBeenLastCalledWith(1825);

  fireEvent.keyDown(slider, { key: 'ArrowLeft' });
  expect(onJumpCenterYear).toHaveBeenLastCalledWith(1775);

  fireEvent.keyDown(slider, { key: 'PageUp' });
  expect(onJumpCenterYear).toHaveBeenLastCalledWith(1900);

  fireEvent.keyDown(slider, { key: 'PageDown' });
  expect(onJumpCenterYear).toHaveBeenLastCalledWith(1700);

  fireEvent.keyDown(slider, { key: 'Home' });
  expect(onJumpCenterYear).toHaveBeenLastCalledWith(domainMinYear);

  fireEvent.keyDown(slider, { key: 'End' });
  expect(onJumpCenterYear).toHaveBeenLastCalledWith(domainMaxYear);
});

test('supports touch and pen pointers for track jump and viewport rect drag', () => {
  const onJumpCenterYear = vi.fn();
  const onSeekCenterYear = vi.fn();
  const { getByTestId } = render(
    <Minimap
      {...defaultProps}
      people={[]}
      onJumpCenterYear={onJumpCenterYear}
      onSeekCenterYear={onSeekCenterYear}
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
  expect(onJumpCenterYear).toHaveBeenCalledWith(
    domainMinYear + domainYears / 2,
  );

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
  expect(onSeekCenterYear).not.toHaveBeenCalled();

  fireEvent.pointerMove(rect, {
    pointerType: 'touch',
    clientX: 115,
    pointerId: 11,
  });
  expect(onSeekCenterYear).toHaveBeenCalledTimes(1);

  // Interrupted by pointercancel -> subsequent drag still works
  fireEvent.pointerCancel(rect, { pointerType: 'touch', pointerId: 11 });
  onSeekCenterYear.mockClear();
  fireEvent.pointerMove(rect, {
    pointerType: 'touch',
    clientX: 130,
    pointerId: 11,
  });
  expect(onSeekCenterYear).not.toHaveBeenCalled();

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
  expect(onSeekCenterYear).toHaveBeenCalledTimes(1);
});
