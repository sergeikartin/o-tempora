import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { buildActiveFilters } from '../../shared/lib/entity';
import type { Person } from '../../shared/types';
import { buildXScale, REFERENCE_PIXELS_PER_YEAR } from './options';
import { TimelineCanvas } from './TimelineCanvas';

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

const aristotle: Person = {
  id: 'Q868',
  slug: 'aristotle',
  name: 'Aristotle',
  lifespan: { start: { year: -383 }, end: { year: -321 } },
  occupationDomain: 'humanities',
  regionTags: [],
  fameScore: 95,
  tagline: '4th-century BCE Classical Greek philosopher and polymath',
  hasProfile: true,
};

const VIEWPORT_WIDTH_PX = 1000;

function renderCanvas(startScrollLeft = 2000) {
  const result = render(
    <TimelineCanvas
      people={[aristotle]}
      conflicts={[]}
      milestones={[]}
      filters={buildActiveFilters()}
      onEntityClick={() => {}}
    />,
  );
  const scrollContainer = result.container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  Object.defineProperty(scrollContainer, 'clientWidth', {
    value: VIEWPORT_WIDTH_PX,
    configurable: true,
  });
  Object.defineProperty(scrollContainer, 'scrollLeft', {
    value: startScrollLeft,
    writable: true,
  });
  return { ...result, scrollContainer };
}

function personLineWidth(container: HTMLElement): number {
  const [peopleSvg] = Array.from(container.querySelectorAll('svg')) as [
    SVGSVGElement,
  ];
  const line = peopleSvg.querySelector('.d3-line');
  return Number(line?.getAttribute('x2')) - Number(line?.getAttribute('x1'));
}

async function wait(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

test('ctrl+wheel and +/- keyboard keys do not zoom the fixed-scale timeline', async () => {
  const { container, scrollContainer } = renderCanvas();
  const initialWidth = personLineWidth(container);

  const ctrlWheel = new WheelEvent('wheel', {
    ctrlKey: true,
    deltaY: -20,
    cancelable: true,
    bubbles: true,
  });
  scrollContainer.dispatchEvent(ctrlWheel);
  expect(ctrlWheel.defaultPrevented).toBe(false);

  fireEvent.keyDown(document.body, { key: '+' });
  fireEvent.keyDown(document.body, { key: '=' });
  fireEvent.keyDown(document.body, { key: '-' });
  await wait(100);

  expect(personLineWidth(container)).toBe(initialWidth);
});

test('shift+wheel pans horizontally, clamped to the start of the timeline', () => {
  const { scrollContainer } = renderCanvas(100);
  // happy-dom's WheelEvent omits MouseEvent modifier keys, so attach shiftKey.
  const dispatchShiftWheel = (deltaY: number) => {
    const event = Object.assign(
      new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }),
      { shiftKey: true },
    );
    scrollContainer.dispatchEvent(event);
  };
  dispatchShiftWheel(60);
  expect(scrollContainer.scrollLeft).toBe(160);
  dispatchShiftWheel(-500);
  expect(scrollContainer.scrollLeft).toBe(0);
});

test('arrow keys pan a tenth of the viewport, half with Shift', () => {
  const { scrollContainer } = renderCanvas(2000);
  fireEvent.keyDown(document.body, { key: 'ArrowRight' });
  expect(scrollContainer.scrollLeft).toBe(2100);
  fireEvent.keyDown(document.body, { key: 'ArrowLeft', shiftKey: true });
  expect(scrollContainer.scrollLeft).toBe(1600);
});

test('arrow keys are ignored in text fields, fieldsets, and under an open modal', () => {
  const { scrollContainer } = renderCanvas(2000);
  const input = document.body.appendChild(document.createElement('input'));
  const fieldset = document.body.appendChild(
    document.createElement('fieldset'),
  );
  const button = fieldset.appendChild(document.createElement('button'));

  fireEvent.keyDown(input, { key: 'ArrowRight' });
  fireEvent.keyDown(button, { key: 'ArrowRight' });

  const modal = document.body.appendChild(document.createElement('div'));
  modal.setAttribute('aria-modal', 'true');
  fireEvent.keyDown(document.body, { key: 'ArrowRight' });

  expect(scrollContainer.scrollLeft).toBe(2000);
});

test('keys with Ctrl, Cmd or Alt held are left to the browser', () => {
  const { scrollContainer } = renderCanvas(2000);
  fireEvent.keyDown(document.body, { key: 'ArrowRight', ctrlKey: true });
  fireEvent.keyDown(document.body, { key: 'ArrowRight', metaKey: true });
  expect(scrollContainer.scrollLeft).toBe(2000);
});

test('the lane regions are keyboard-focusable', () => {
  const { getByRole } = renderCanvas();
  expect(getByRole('region', { name: 'People' }).tabIndex).toBe(0);
});

test('a released mouse drag coasts on, and stops exactly at the end of the timeline', async () => {
  const maxScrollLeft =
    buildXScale(REFERENCE_PIXELS_PER_YEAR).totalWidth - VIEWPORT_WIDTH_PX;
  const { scrollContainer } = renderCanvas(maxScrollLeft - 150);

  fireEvent.pointerDown(scrollContainer, {
    pointerType: 'mouse',
    button: 0,
    clientX: 500,
    pointerId: 1,
  });
  await wait(10);
  fireEvent.pointerMove(scrollContainer, {
    pointerType: 'mouse',
    clientX: 480,
    pointerId: 1,
  });
  await wait(10);
  fireEvent.pointerMove(scrollContainer, {
    pointerType: 'mouse',
    clientX: 440,
    pointerId: 1,
  });
  fireEvent.pointerUp(scrollContainer, { pointerType: 'mouse', pointerId: 1 });
  const atRelease = scrollContainer.scrollLeft;

  await wait(1500);
  expect(scrollContainer.scrollLeft).toBeGreaterThan(atRelease);
  expect(scrollContainer.scrollLeft).toBeLessThanOrEqual(maxScrollLeft);
  expect(scrollContainer.scrollLeft).toBe(maxScrollLeft);
});
