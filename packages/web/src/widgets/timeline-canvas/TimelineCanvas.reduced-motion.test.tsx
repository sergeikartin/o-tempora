import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { buildActiveFilters } from '../../shared/lib/entity';
import { invalidateDurationCache } from '../../shared/lib/motion';
import type { Person } from '../../shared/types';
import { TimelineCanvas } from './TimelineCanvas';

afterEach(cleanup);

beforeAll(() => {
  invalidateDurationCache();
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
  document.documentElement.style.setProperty(
    '--motion-duration-base',
    '0.01ms',
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
  document.documentElement.style.removeProperty('--motion-duration-base');
  invalidateDurationCache();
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

test('with prefers-reduced-motion: reduce, a released mouse drag stops where it was released instead of coasting', async () => {
  const { container } = render(
    <TimelineCanvas
      people={[aristotle]}
      conflicts={[]}
      milestones={[]}
      filters={buildActiveFilters()}
      onEntityClick={() => {}}
    />,
  );
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  Object.defineProperty(scrollContainer, 'scrollLeft', {
    value: 2000,
    writable: true,
  });
  const wait = (ms: number) =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });

  fireEvent.pointerDown(scrollContainer, {
    pointerType: 'mouse',
    button: 0,
    clientX: 500,
    pointerId: 1,
  });
  await wait(10);
  fireEvent.pointerMove(scrollContainer, {
    pointerType: 'mouse',
    clientX: 440,
    pointerId: 1,
  });
  fireEvent.pointerUp(scrollContainer, { pointerType: 'mouse', pointerId: 1 });
  expect(scrollContainer.scrollLeft).toBe(2060);

  await wait(300);
  expect(scrollContainer.scrollLeft).toBe(2060);
});
