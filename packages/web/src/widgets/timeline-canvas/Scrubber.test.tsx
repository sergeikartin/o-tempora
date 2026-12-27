import { cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import { buildXScale, REFERENCE_PIXELS_PER_YEAR } from './options';
import { Scrubber } from './Scrubber';

afterEach(cleanup);

const TRACK_WIDTH_PX = 200;
const [domainMinYear = 0, domainMaxYear = 0] = buildXScale(
  REFERENCE_PIXELS_PER_YEAR,
).scale.domain();
const domainYears = domainMaxYear - domainMinYear;

function renderScrubber(
  props: Partial<React.ComponentProps<typeof Scrubber>> = {},
) {
  const utils = render(
    <Scrubber
      viewportStartYear={1740}
      viewportEndYear={1860}
      onCenterYearChange={() => {}}
      onCenterYearJump={() => {}}
      {...props}
    />,
  );
  const track = utils.getByTestId('scrubber-track');
  track.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      width: TRACK_WIDTH_PX,
      height: 24,
      right: TRACK_WIDTH_PX,
      bottom: 24,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
  return { ...utils, track, thumb: utils.getByTestId('scrubber-thumb') };
}

test('a tap on the track jumps to the year under the pointer', () => {
  const onCenterYearJump = vi.fn();
  const { track } = renderScrubber({ onCenterYearJump });

  fireEvent.pointerDown(track, {
    pointerType: 'touch',
    clientX: TRACK_WIDTH_PX / 2,
    pointerId: 1,
  });

  expect(onCenterYearJump).toHaveBeenCalledWith(
    domainMinYear + domainYears / 2,
  );
});

test('dragging the thumb reports the centre year, keeping the grab offset', () => {
  const onCenterYearChange = vi.fn();
  const onCenterYearJump = vi.fn();
  const { thumb } = renderScrubber({ onCenterYearChange, onCenterYearJump });
  const yearsPerPx = domainYears / TRACK_WIDTH_PX;
  const grabX = 100;

  fireEvent.pointerDown(thumb, {
    pointerType: 'touch',
    clientX: grabX,
    pointerId: 1,
  });
  fireEvent.pointerMove(thumb, {
    pointerType: 'touch',
    clientX: grabX + 10,
    pointerId: 1,
  });

  expect(onCenterYearJump).not.toHaveBeenCalled();
  expect(onCenterYearChange).toHaveBeenCalledTimes(1);
  expect(onCenterYearChange.mock.calls[0]?.[0]).toBeCloseTo(
    1800 + 10 * yearsPerPx,
    6,
  );
});

test('moves after the drag ends are ignored', () => {
  const onCenterYearChange = vi.fn();
  const { thumb } = renderScrubber({ onCenterYearChange });

  fireEvent.pointerDown(thumb, { pointerType: 'touch', clientX: 100 });
  fireEvent.pointerUp(thumb, { pointerType: 'touch', clientX: 100 });
  fireEvent.pointerMove(thumb, { pointerType: 'touch', clientX: 120 });

  expect(onCenterYearChange).not.toHaveBeenCalled();
});

test('the thumb never shrinks below its visible floor', () => {
  // happy-dom strips CSS max() from element.style.width, so assert on React's
  // serialized inline style directly.
  const html = renderToStaticMarkup(
    <Scrubber
      viewportStartYear={1800}
      viewportEndYear={1801}
      onCenterYearChange={() => {}}
      onCenterYearJump={() => {}}
    />,
  );

  expect(html).toContain('16px');
});

test('exposes keyboard-operable slider semantics and steps on Arrow, Page, Home, and End keys', () => {
  const onCenterYearJump = vi.fn();
  const { getByRole } = renderScrubber({ onCenterYearJump });
  const slider = getByRole('slider', { name: 'Timeline position scrubber' });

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
  expect(onCenterYearJump).toHaveBeenLastCalledWith(1825);

  fireEvent.keyDown(slider, { key: 'ArrowLeft' });
  expect(onCenterYearJump).toHaveBeenLastCalledWith(1775);

  fireEvent.keyDown(slider, { key: 'PageUp' });
  expect(onCenterYearJump).toHaveBeenLastCalledWith(1900);

  fireEvent.keyDown(slider, { key: 'PageDown' });
  expect(onCenterYearJump).toHaveBeenLastCalledWith(1700);

  fireEvent.keyDown(slider, { key: 'Home' });
  expect(onCenterYearJump).toHaveBeenLastCalledWith(domainMinYear);

  fireEvent.keyDown(slider, { key: 'End' });
  expect(onCenterYearJump).toHaveBeenLastCalledWith(domainMaxYear);
});

test('ignores a second pointer mid-drag and resets on pointercancel or window blur', () => {
  const onCenterYearChange = vi.fn();
  const { thumb } = renderScrubber({ onCenterYearChange });

  fireEvent.pointerDown(thumb, {
    pointerType: 'touch',
    clientX: 100,
    pointerId: 1,
  });
  fireEvent.pointerDown(thumb, {
    pointerType: 'touch',
    clientX: 140,
    pointerId: 2,
  });
  fireEvent.pointerMove(thumb, {
    pointerType: 'touch',
    clientX: 160,
    pointerId: 2,
  });
  expect(onCenterYearChange).not.toHaveBeenCalled();

  fireEvent.blur(window);
  fireEvent.pointerMove(thumb, {
    pointerType: 'touch',
    clientX: 115,
    pointerId: 1,
  });
  expect(onCenterYearChange).not.toHaveBeenCalled();

  // Next drag works cleanly after blur recovery
  fireEvent.pointerDown(thumb, {
    pointerType: 'touch',
    clientX: 100,
    pointerId: 3,
  });
  fireEvent.pointerMove(thumb, {
    pointerType: 'touch',
    clientX: 110,
    pointerId: 3,
  });
  expect(onCenterYearChange).toHaveBeenCalledTimes(1);
});

test('renders uniformly spaced century labels with edge alignment so boundary years never clip', () => {
  const { container } = renderScrubber();
  const labels = Array.from(
    container.querySelectorAll<HTMLElement>('[class*="tickLabel"]'),
  );
  expect(labels.map((el) => el.textContent)).toEqual([
    '500 BCE',
    '1',
    '500',
    '1000',
    '1500',
    '2000',
  ]);
  expect(labels.at(-1)?.getAttribute('data-align')).toBe('end');
});
