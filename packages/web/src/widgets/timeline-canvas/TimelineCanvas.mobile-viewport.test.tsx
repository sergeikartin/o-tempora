import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { buildActiveFilters } from '../../shared/lib/entity';
import type { Person } from '../../shared/types';
import { TimelineCanvas } from './TimelineCanvas';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

let mobileMatches = false;

function mockMatchMedia() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query.includes('max-width') ? mobileMatches : false;
    },
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
}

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

const defaultFilters = buildActiveFilters();

test('below the mobile breakpoint, Minimap does not render and Scrubber renders', () => {
  mobileMatches = true;
  mockMatchMedia();
  const { queryByTestId } = render(
    <TimelineCanvas
      people={[aristotle]}
      conflicts={[]}
      milestones={[]}
      filters={defaultFilters}
      onEntityClick={() => {}}
    />,
  );

  expect(queryByTestId('minimap-track')).toBeNull();
  expect(queryByTestId('scrubber-track')).not.toBeNull();
});

test('above the mobile breakpoint, Minimap renders and Scrubber does not', async () => {
  mobileMatches = false;
  mockMatchMedia();
  const { findByTestId, queryByTestId } = render(
    <TimelineCanvas
      people={[aristotle]}
      conflicts={[]}
      milestones={[]}
      filters={defaultFilters}
      onEntityClick={() => {}}
    />,
  );

  expect(await findByTestId('minimap-track')).not.toBeNull();
  expect(queryByTestId('scrubber-track')).toBeNull();
});
