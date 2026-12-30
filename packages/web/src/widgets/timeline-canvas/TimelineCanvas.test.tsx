import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  CENTURY_STEP_YEARS,
  PAN_MIN_YEAR,
  phaseOffsetYears,
  QUARTER_CENTURY_STEP_YEARS,
} from '../../shared/config';
import {
  buildActiveFilters,
  EMPTY_FILTER_SELECTION,
} from '../../shared/lib/entity';
import type { Conflict, Milestone, Person } from '../../shared/types';
import * as mapToItems from './map-to-items';
import { REFERENCE_PIXELS_PER_YEAR } from './options';
import { type EraHighlight, TimelineCanvas } from './TimelineCanvas';

afterEach(cleanup);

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

const unprofiledScholar: Person = {
  id: 'Q999',
  slug: 'unprofiled-scholar',
  name: 'Unprofiled Scholar',
  lifespan: { start: { year: 1800 }, end: { year: 1860 } },
  occupationDomain: 'humanities',
  regionTags: ['western-europe'],
  fameScore: 90,
  tagline: 'Scholar without a profile',
};

const specializedProfiled: Person = {
  id: 'Q998',
  slug: 'specialized-profiled',
  name: 'Specialized Profiled',
  lifespan: { start: { year: 1810 }, end: { year: 1870 } },
  occupationDomain: 'humanities',
  regionTags: ['western-europe'],
  fameScore: 86,
  tagline: 'Notable figure with a Specialized profile',
  hasProfile: true,
};

const fixturePeople: Person[] = [aristotle];

const fixtureConflicts: Conflict[] = [
  {
    id: 'Q8663',
    slug: 'korean-war',
    name: 'Korean War',
    period: { start: { year: 1950 }, end: { year: 1953 } },
    regionTags: ['eastern-asia'],
    fameScore: 90,
    tagline: 'war between North and South Korea, 1950–1953',
    hasProfile: true,
  },
];

const fixtureMilestones: Milestone[] = [
  {
    id: 'Q2736',
    slug: 'association-football',
    name: 'association football',
    at: { year: 1863 },
    categoryGroup: 'science-innovation',
    regionTags: [],
    fameScore: 90,
    tagline: 'sport that is practiced between two teams of eleven players',
    hasProfile: true,
  },
];

const defaultFilters = buildActiveFilters();
const noopEntityClick = () => {};

test('renders both lanes with L1+L2 curated Profiles only, no zoom buttons, and a century overview heading', () => {
  const { container, queryByLabelText } = render(
    <TimelineCanvas
      people={[aristotle, unprofiledScholar, specializedProfiled]}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={defaultFilters}
      onEntityClick={noopEntityClick}
    />,
  );

  const svgs = Array.from(container.querySelectorAll('svg')).filter(
    (svg) => svg.getAttribute('data-testid') !== 'minimap-ridge',
  );
  expect(svgs).toHaveLength(2);
  const [peopleSvg, conflictsMilestonesSvg] = svgs as [
    SVGSVGElement,
    SVGSVGElement,
  ];
  expect(peopleSvg.querySelectorAll('.d3-line')).toHaveLength(1);
  expect(conflictsMilestonesSvg.querySelectorAll('.d3-line')).toHaveLength(1);
  expect(container.querySelectorAll('.d3-dot')).toHaveLength(1);
  expect(container.querySelector('.d3-name')?.textContent).toBe('Aristotle');

  // No zoom buttons on fixed-scale timeline
  expect(queryByLabelText('Zoom in')).toBeNull();
  expect(queryByLabelText('Zoom out')).toBeNull();

  // Default 1740–1860 viewport displays century overview heading, not exact years
  const heading = container.querySelector('[class*="focusRange"]');
  expect(heading?.textContent).toBe('18th – 19th century');
});

test('computes Row Depth once and threads the same resolvers to every consumer', () => {
  const computeRowAssignment = vi.spyOn(mapToItems, 'computeRowAssignment');

  render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={defaultFilters}
      onEntityClick={noopEntityClick}
    />,
  );

  expect(computeRowAssignment).toHaveBeenCalledTimes(1);
  expect(computeRowAssignment).toHaveBeenCalledWith(
    fixturePeople,
    fixtureConflicts,
    fixtureMilestones,
  );

  computeRowAssignment.mockRestore();
});

test('the two lane sections and the year axis share the same rendered width', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={defaultFilters}
      onEntityClick={noopEntityClick}
    />,
  );

  const svgs = Array.from(container.querySelectorAll('svg')).filter(
    (svg) => svg.getAttribute('data-testid') !== 'minimap-ridge',
  );
  expect(svgs).toHaveLength(2);
  const svgWidthsPx = svgs.map((svg) => Number(svg.getAttribute('width')));
  const axisWidthsPx = Array.from(
    container.querySelectorAll('.year-axis-ruler'),
  ).map((ruler) =>
    parseFloat(
      ((ruler.parentElement as HTMLElement)?.style.width ?? '').replace(
        'px',
        '',
      ),
    ),
  );
  expect(new Set([...svgWidthsPx, ...axisWidthsPx]).size).toBe(1);
});

test('the full-height 25-year zebra striping is split into a BCE and a CE region with different tick phases', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={defaultFilters}
      onEntityClick={noopEntityClick}
    />,
  );

  const zebraBands = Array.from(
    container.querySelectorAll('[class*="zebraBand"]'),
  );
  expect(zebraBands).toHaveLength(2);
  const [bceBand, ceBand] = zebraBands as [HTMLElement, HTMLElement];
  expect(
    parseFloat(bceBand.style.getPropertyValue('--zebra-offset-px')),
  ).toBeCloseTo(
    REFERENCE_PIXELS_PER_YEAR *
      phaseOffsetYears(QUARTER_CENTURY_STEP_YEARS, 1, PAN_MIN_YEAR),
  );
  expect(
    parseFloat(bceBand.style.getPropertyValue('--century-seam-offset-px')),
  ).toBeCloseTo(
    REFERENCE_PIXELS_PER_YEAR *
      phaseOffsetYears(CENTURY_STEP_YEARS, 1, PAN_MIN_YEAR),
  );
  expect(parseFloat(ceBand.style.getPropertyValue('--zebra-offset-px'))).toBe(
    0,
  );
  expect(
    parseFloat(ceBand.style.getPropertyValue('--century-seam-offset-px')),
  ).toBe(0);
  const zebraLayer = container.querySelector(
    '[class*="zebraLayer"]',
  ) as HTMLElement;
  const totalWidth = parseFloat(zebraLayer.style.width);
  expect(
    parseFloat(bceBand.style.width) + parseFloat(ceBand.style.width),
  ).toBeCloseTo(totalWidth);
});

test('renders a single year axis between People and Conflicts+Milestones inside an edge-faded axis viewport', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={defaultFilters}
      onEntityClick={noopEntityClick}
    />,
  );

  expect(container.querySelectorAll('.year-axis-ruler')).toHaveLength(1);
  const axisViewport = container.querySelector(
    '[class*="axisViewport"]',
  ) as HTMLElement | null;
  expect(axisViewport).toBeTruthy();
  expect(axisViewport?.getAttribute('data-has-more-left')).toBe('true');
});

test('mouse-dragging the scroll container pans it; releasing stops the pan', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={defaultFilters}
      onEntityClick={noopEntityClick}
    />,
  );
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  Object.defineProperty(scrollContainer, 'scrollLeft', {
    value: 100,
    writable: true,
  });

  fireEvent.pointerDown(scrollContainer, {
    pointerType: 'mouse',
    button: 0,
    clientX: 500,
    pointerId: 1,
  });
  fireEvent.pointerMove(scrollContainer, {
    pointerType: 'mouse',
    clientX: 460,
    pointerId: 1,
  });
  expect(scrollContainer.scrollLeft).toBe(140);

  fireEvent.pointerUp(scrollContainer, { pointerType: 'mouse', pointerId: 1 });
  fireEvent.pointerMove(scrollContainer, {
    pointerType: 'mouse',
    clientX: 300,
    pointerId: 1,
  });
  expect(scrollContainer.scrollLeft).toBe(140);
});

test('dragging the Minimap viewport rect scrolls the container', async () => {
  const { container, findByTestId } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={defaultFilters}
      onEntityClick={noopEntityClick}
    />,
  );
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  const track = await findByTestId('minimap-track');
  const rect = await findByTestId('minimap-viewport-rect');
  const startScrollLeft = scrollContainer.scrollLeft;
  Object.defineProperty(track, 'clientWidth', {
    value: 100,
    configurable: true,
  });
  const totalWidth = Number(
    (
      (container.querySelector('[class*="yearAxis"]') as HTMLElement | null)
        ?.style.width ?? ''
    ).replace('px', ''),
  );

  fireEvent.pointerDown(rect, {
    pointerType: 'mouse',
    button: 0,
    clientX: 50,
    pointerId: 1,
  });
  fireEvent.pointerMove(rect, {
    pointerType: 'mouse',
    clientX: 40,
    pointerId: 1,
  });

  const expectedScrollLeft = Math.max(startScrollLeft - 0.1 * totalWidth, 0);
  expect(scrollContainer.scrollLeft).toBeCloseTo(expectedScrollLeft);

  fireEvent.pointerUp(rect, { pointerType: 'mouse', pointerId: 1 });
  fireEvent.pointerMove(rect, {
    pointerType: 'mouse',
    clientX: 20,
    pointerId: 1,
  });
  expect(scrollContainer.scrollLeft).toBeCloseTo(expectedScrollLeft);
});

test('clicking the Minimap track outside the viewport rect jumps toward the click position', async () => {
  const { container, findByTestId } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={defaultFilters}
      onEntityClick={noopEntityClick}
    />,
  );
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  const track = await findByTestId('minimap-track');
  Object.defineProperty(scrollContainer, 'clientWidth', {
    value: 1000,
    configurable: true,
  });
  Object.defineProperty(scrollContainer, 'scrollLeft', {
    value: 0,
    writable: true,
  });
  Object.defineProperty(track, 'clientWidth', {
    value: 200,
    configurable: true,
  });
  track.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      width: 200,
      height: 14,
      right: 200,
      bottom: 14,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
  const totalWidth = Number(
    (
      (container.querySelector('[class*="yearAxis"]') as HTMLElement | null)
        ?.style.width ?? ''
    ).replace('px', ''),
  );

  fireEvent.pointerDown(track, {
    pointerType: 'mouse',
    button: 0,
    clientX: 100,
    pointerId: 2,
  });

  const maxScrollLeft = totalWidth - 1000;
  const expectedScrollLeft = Math.min(
    Math.max((100 / 200) * totalWidth - 500, 0),
    maxScrollLeft,
  );
  expect(scrollContainer.scrollLeft).toBeCloseTo(expectedScrollLeft);
});

test('releasing a drag suppresses the click event that follows it; sub-threshold jitter still clicks', () => {
  const onEntityClick = vi.fn();
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={defaultFilters}
      onEntityClick={onEntityClick}
    />,
  );
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  const line = container.querySelector('.d3-line') as SVGLineElement;

  fireEvent.pointerDown(scrollContainer, {
    pointerType: 'mouse',
    button: 0,
    clientX: 500,
    pointerId: 1,
  });
  fireEvent.pointerMove(scrollContainer, {
    pointerType: 'mouse',
    clientX: 460,
    pointerId: 1,
  });
  fireEvent.pointerUp(scrollContainer, { pointerType: 'mouse', pointerId: 1 });
  fireEvent.click(line);
  expect(onEntityClick).not.toHaveBeenCalled();

  fireEvent.pointerDown(scrollContainer, {
    pointerType: 'mouse',
    button: 0,
    clientX: 500,
    pointerId: 2,
  });
  fireEvent.pointerMove(scrollContainer, {
    pointerType: 'mouse',
    clientX: 502,
    pointerId: 2,
  });
  fireEvent.pointerUp(scrollContainer, { pointerType: 'mouse', pointerId: 2 });
  fireEvent.click(line);
  expect(onEntityClick).toHaveBeenCalledWith({
    id: 'Q868',
    entityType: 'person',
  });
});

test('touch pointers do not trigger drag-to-pan or pinch-zoom', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={defaultFilters}
      onEntityClick={noopEntityClick}
    />,
  );
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  Object.defineProperty(scrollContainer, 'scrollLeft', {
    value: 100,
    writable: true,
  });

  fireEvent.pointerDown(scrollContainer, {
    pointerType: 'touch',
    clientX: 500,
    pointerId: 1,
  });
  fireEvent.pointerMove(scrollContainer, {
    pointerType: 'touch',
    clientX: 460,
    pointerId: 1,
  });
  expect(scrollContainer.scrollLeft).toBe(100);
});

test('Occupation Domain and Region filters exclude non-matching profiles unless pinned by era lens', () => {
  const { container, rerender } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={buildActiveFilters({
        ...EMPTY_FILTER_SELECTION,
        selectedDomains: ['science-technology'],
        selectedRegions: ['northern-africa'],
      })}
      onEntityClick={noopEntityClick}
    />,
  );
  expect(container.querySelectorAll('.d3-line')).toHaveLength(0);
  expect(container.querySelectorAll('.d3-dot')).toHaveLength(0);

  // Pinning Aristotle keeps him rendered even while filters exclude humanities
  rerender(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={buildActiveFilters(
        {
          ...EMPTY_FILTER_SELECTION,
          selectedDomains: ['science-technology'],
        },
        'aristotle',
      )}
      onEntityClick={noopEntityClick}
    />,
  );
  expect(container.querySelector('[data-entity-id="Q868"]')).toBeTruthy();
  expect(container.querySelector('[data-empty-filter-state]')).toBeNull();
});

test('shows a zero-match empty state with a Clear filters action only when active filters leave no visible entries', () => {
  const onClearFilters = vi.fn();
  const { container, getByRole, queryByRole, rerender } = render(
    <TimelineCanvas
      people={[]}
      conflicts={[]}
      milestones={[]}
      filters={defaultFilters}
      onClearFilters={onClearFilters}
      onEntityClick={noopEntityClick}
    />,
  );

  // Unfiltered timeline does not show the filter empty state.
  expect(queryByRole('status')).toBeNull();

  // Active filters with 0 matching entries render the status card + recovery button.
  rerender(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={buildActiveFilters({
        ...EMPTY_FILTER_SELECTION,
        selectedDomains: ['sports'],
        selectedRegions: ['melanesia'],
      })}
      onClearFilters={onClearFilters}
      onEntityClick={noopEntityClick}
    />,
  );

  const status = getByRole('status');
  expect(status.textContent).toContain('No entries match these filters');
  fireEvent.click(getByRole('button', { name: 'Clear filters' }));
  expect(onClearFilters).toHaveBeenCalledTimes(1);
  expect(container.querySelector('[data-empty-filter-state]')).toBe(status);
});

test('renders shaded band + two dashed bounds for period eraHighlight and crisp vertical line for point Milestone', () => {
  const onClearEra = vi.fn();
  const periodEra: EraHighlight = {
    ref: { id: 'Q868', entityType: 'person' },
    slug: 'aristotle',
    name: 'Aristotle',
    startYear: -383,
    endYear: -321,
    isPoint: false,
    dateLabel: '384 BCE',
    hasProfile: true,
  };
  const { container, getByRole, rerender } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={buildActiveFilters(EMPTY_FILTER_SELECTION, 'aristotle')}
      onEntityClick={noopEntityClick}
      eraHighlight={periodEra}
      onClearEra={onClearEra}
    />,
  );

  expect(container.querySelector('[data-era-highlight="band"]')).toBeTruthy();
  expect(container.querySelector('[data-era-bound="start"]')).toBeTruthy();
  expect(container.querySelector('[data-era-bound="end"]')).toBeTruthy();
  expect(container.querySelector('[data-era-highlight="point"]')).toBeNull();

  const banner = container.querySelector('[data-era-banner]');
  expect(banner?.textContent).toContain('Viewing Aristotle’s era');
  expect(
    getByRole('link', { name: 'Back to profile' }).getAttribute('href'),
  ).toBe('/aristotle/');

  fireEvent.click(getByRole('button', { name: 'Clear' }));
  expect(onClearEra).toHaveBeenCalledTimes(1);

  // Switch to point Milestone (unprofiled)
  const pointEra: EraHighlight = {
    ref: { id: 'Q2736', entityType: 'milestone' },
    slug: 'association-football',
    name: 'association football',
    startYear: 1863,
    endYear: 1863,
    isPoint: true,
    dateLabel: '1863',
    hasProfile: false,
  };
  rerender(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={buildActiveFilters(
        EMPTY_FILTER_SELECTION,
        'association-football',
      )}
      onEntityClick={noopEntityClick}
      eraHighlight={pointEra}
      onClearEra={onClearEra}
    />,
  );

  expect(container.querySelector('[data-era-highlight="point"]')).toBeTruthy();
  expect(container.querySelector('[data-era-highlight="band"]')).toBeNull();
  expect(
    getByRole('link', { name: 'Back to overview' }).getAttribute('href'),
  ).toBe('/entry/?s=association-football');
  expect(container.querySelector('[data-era-banner]')?.textContent).toContain(
    'Viewing association football (1863)',
  );
});

test('clicking a mark reports its entity id/type; empty space or invalid entity types are ignored', () => {
  const onEntityClick = vi.fn();
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={defaultFilters}
      onEntityClick={onEntityClick}
    />,
  );

  const line = container.querySelector('.d3-line') as SVGLineElement;
  fireEvent.click(line);
  expect(onEntityClick).toHaveBeenCalledWith({
    id: 'Q868',
    entityType: 'person',
  });

  onEntityClick.mockClear();
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  fireEvent.click(scrollContainer);
  expect(onEntityClick).not.toHaveBeenCalled();

  line.setAttribute('data-entity-type', 'not-a-real-type');
  fireEvent.click(line);
  expect(onEntityClick).not.toHaveBeenCalled();
});

test('marks are keyboard-focusable links with descriptive labels, activate on Enter/Space, and scroll into view on focus', () => {
  const onEntityClick = vi.fn();
  const { container, getByRole } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      filters={defaultFilters}
      onEntityClick={onEntityClick}
    />,
  );
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  Object.defineProperty(scrollContainer, 'clientWidth', {
    value: 1000,
    configurable: true,
  });
  Object.defineProperty(scrollContainer, 'scrollLeft', {
    value: 20000,
    writable: true,
  });

  const aristotleLink = getByRole('link', { name: /Aristotle.*384.*322 BCE/ });
  expect(aristotleLink.getAttribute('tabindex')).toBe('0');

  fireEvent.focusIn(aristotleLink);
  expect(scrollContainer.scrollLeft).toBeLessThan(20000);

  fireEvent.keyDown(aristotleLink, { key: 'Enter' });
  expect(onEntityClick).toHaveBeenCalledWith({
    id: 'Q868',
    entityType: 'person',
  });

  onEntityClick.mockClear();
  const koreanWarLink = getByRole('link', { name: /Korean War.*1950.*1953/ });
  fireEvent.keyDown(koreanWarLink, { key: ' ' });
  expect(onEntityClick).toHaveBeenCalledWith({
    id: 'Q8663',
    entityType: 'conflict',
  });
});

test('omits pre-domain marks before PAN_MIN_YEAR while keeping marks inside or crossing PAN_MIN_YEAR', () => {
  const preDomainPerson: Person = {
    id: 'Q-solomon',
    slug: 'solomon',
    name: 'Solomon',
    lifespan: { start: { year: -1010 }, end: { year: -930 } },
    occupationDomain: 'institutions',
    regionTags: [],
    fameScore: 95,
    tagline: '',
    hasProfile: true,
  };
  const crossingPerson: Person = {
    id: 'Q-dido',
    slug: 'dido',
    name: 'Dido',
    lifespan: {
      start: { year: PAN_MIN_YEAR - 40 },
      end: { year: PAN_MIN_YEAR + 40 },
    },
    occupationDomain: 'institutions',
    regionTags: [],
    fameScore: 90,
    tagline: '',
    hasProfile: true,
  };
  const preDomainConflict: Conflict = {
    id: 'Q-trojan',
    slug: 'trojan-war',
    name: 'Trojan War',
    period: { start: { year: -1257 }, end: { year: -1179 } },
    regionTags: [],
    fameScore: 90,
    tagline: '',
    hasProfile: true,
  };
  const preDomainPoint: Milestone = {
    id: 'Q-pre-point',
    slug: 'pre-point',
    name: 'Pre-domain point',
    at: { year: PAN_MIN_YEAR - 5 },
    categoryGroup: 'social-culture',
    regionTags: [],
    fameScore: 85,
    tagline: '',
    hasProfile: true,
  };
  const carthage: Milestone = {
    id: 'Q6343',
    slug: 'founding-of-carthage',
    name: 'Founding of Carthage',
    at: { year: -814, approximate: true },
    categoryGroup: 'social-culture',
    regionTags: ['northern-africa'],
    fameScore: 83,
    tagline: 'Historical city in Tunisia',
    hasProfile: true,
  };

  const { container } = render(
    <TimelineCanvas
      people={[preDomainPerson, crossingPerson]}
      conflicts={[preDomainConflict]}
      milestones={[preDomainPoint, carthage]}
      filters={defaultFilters}
      onEntityClick={noopEntityClick}
    />,
  );

  expect(container.querySelector('[data-entity-id="Q-solomon"]')).toBeNull();
  expect(container.querySelector('[data-entity-id="Q-trojan"]')).toBeNull();
  expect(container.querySelector('[data-entity-id="Q-pre-point"]')).toBeNull();
  expect(container.querySelector('[data-entity-id="Q-dido"]')).toBeTruthy();
  expect(container.querySelector('[data-entity-id="Q6343"]')).toBeTruthy();
});
