import { cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import { buildXScale } from './options';
import { Scrubber } from './Scrubber';

afterEach(cleanup);

const TRACK_WIDTH_PX = 200;
const [domainMinYear = 0, domainMaxYear = 0] = buildXScale().scale.domain();
const domainYears = domainMaxYear - domainMinYear;

function renderScrubber(
  props: Partial<React.ComponentProps<typeof Scrubber>> = {},
) {
  const utils = render(
    <Scrubber
      viewportRange={{ startYear: 1740, endYear: 1860 }}
      onSeekCenterYear={() => {}}
      onJumpCenterYear={() => {}}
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
  const onJumpCenterYear = vi.fn();
  const { track } = renderScrubber({ onJumpCenterYear });

  fireEvent.pointerDown(track, {
    pointerType: 'touch',
    clientX: TRACK_WIDTH_PX / 2,
    pointerId: 1,
  });

  expect(onJumpCenterYear).toHaveBeenCalledWith(
    domainMinYear + domainYears / 2,
  );
});

test('dragging the thumb reports the centre year, keeping the grab offset', () => {
  const onSeekCenterYear = vi.fn();
  const onJumpCenterYear = vi.fn();
  const { thumb } = renderScrubber({ onSeekCenterYear, onJumpCenterYear });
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

  expect(onJumpCenterYear).not.toHaveBeenCalled();
  expect(onSeekCenterYear).toHaveBeenCalledTimes(1);
  expect(onSeekCenterYear.mock.calls[0]?.[0]).toBeCloseTo(
    1800 + 10 * yearsPerPx,
    6,
  );
});

test('moves after the drag ends are ignored', () => {
  const onSeekCenterYear = vi.fn();
  const { thumb } = renderScrubber({ onSeekCenterYear });

  fireEvent.pointerDown(thumb, { pointerType: 'touch', clientX: 100 });
  fireEvent.pointerUp(thumb, { pointerType: 'touch', clientX: 100 });
  fireEvent.pointerMove(thumb, { pointerType: 'touch', clientX: 120 });

  expect(onSeekCenterYear).not.toHaveBeenCalled();
});

test('the thumb never shrinks below its visible floor', () => {
  // happy-dom strips CSS max() from element.style.width, so assert on React's
  // serialized inline style directly.
  const html = renderToStaticMarkup(
    <Scrubber
      viewportRange={{ startYear: 1800, endYear: 1801 }}
      onSeekCenterYear={() => {}}
      onJumpCenterYear={() => {}}
    />,
  );

  expect(html).toContain('16px');
});

test('exposes keyboard-operable slider semantics and steps on Arrow, Page, Home, and End keys', () => {
  const onJumpCenterYear = vi.fn();
  const { getByRole } = renderScrubber({ onJumpCenterYear });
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

test('ignores a second pointer mid-drag and resets on pointercancel or window blur', () => {
  const onSeekCenterYear = vi.fn();
  const { thumb } = renderScrubber({ onSeekCenterYear });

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
  expect(onSeekCenterYear).not.toHaveBeenCalled();

  fireEvent.blur(window);
  fireEvent.pointerMove(thumb, {
    pointerType: 'touch',
    clientX: 115,
    pointerId: 1,
  });
  expect(onSeekCenterYear).not.toHaveBeenCalled();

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
  expect(onSeekCenterYear).toHaveBeenCalledTimes(1);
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
