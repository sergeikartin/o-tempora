import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import type { ConflictsMilestonesFilterValue } from '../../shared/config';
import type {
  ConflictEntry,
  Milestone,
  OccupationDomain,
  Person,
  Region,
} from '../../shared/types';
import * as mapToItems from './map-to-items';
import { zoomIn } from './options';
import { TimelineCanvas } from './TimelineCanvas';

afterEach(cleanup);

// Without global.css the motion token falls back to zero, but the animation
// still needs a requestAnimationFrame to commit.
async function waitOutZoomAnimation() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
}

const aristotle: Person = {
  id: 'Q868',
  slug: 'Q868',
  name: 'Aristotle',
  lifespan: { start: { year: -383 }, end: { year: -321 } },
  occupationDomain: 'humanities',
  regionTags: [],
  fameScore: 317,
  tagline: '4th-century BCE Classical Greek philosopher and polymath',
};

const fixturePeople: Person[] = [aristotle];

const fixtureConflicts: ConflictEntry[] = [
  {
    id: 'Q8663',
    slug: 'Q8663',
    name: 'Korean War',
    period: { start: { year: 1950 }, end: { year: 1953 } },
    category: 'war',
    regionTags: ['eastern-asia'],
    fameScore: 143,
    tagline: 'war between North and South Korea, 1950–1953',
  },
];

const fixtureMilestones: Milestone[] = [
  {
    id: 'Q2736',
    slug: 'Q2736',
    name: 'association football',
    at: { year: 1863 },
    category: 'everyday-technology',
    regionTags: [],
    fameScore: 296,
    tagline: 'sport that is practiced between two teams of eleven players',
  },
];

const defaultFameScoreValues = { people: 90, conflicts: 100, milestones: 200 };
const defaultSelectedDomains: OccupationDomain[] = [];
const defaultSelectedRegions: Region[] = [];
const defaultSelectedConflictsMilestonesValues: ConflictsMilestonesFilterValue[] =
  [];
const noopEntityClick = () => {};

test('renders both lanes, each populated from its own dataset', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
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
});

test('computes Row Depth once and threads the same resolvers to every consumer', () => {
  const computeRowAssignment = vi.spyOn(mapToItems, 'computeRowAssignment');

  render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );

  // The lanes and Minimap must share the same row assignment so Row Depth stays in sync.
  expect(computeRowAssignment).toHaveBeenCalledTimes(1);
  expect(computeRowAssignment).toHaveBeenCalledWith(
    fixturePeople,
    fixtureConflicts,
    fixtureMilestones,
  );

  computeRowAssignment.mockRestore();
});

test('the two lane sections and every year axis share the same rendered width', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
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
  // The BCE and CE stripes need separate phases to stay aligned with their ruler ticks.
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );

  const zebraBands = Array.from(
    container.querySelectorAll('[class*="zebraBand"]'),
  );
  expect(zebraBands).toHaveLength(2);
  const [bceBand, ceBand] = zebraBands as [HTMLElement, HTMLElement];
  expect(bceBand.style.getPropertyValue('--zebra-offset-px')).not.toBe(
    ceBand.style.getPropertyValue('--zebra-offset-px'),
  );
  const zebraLayer = container.querySelector(
    '[class*="zebraLayer"]',
  ) as HTMLElement;
  const totalWidth = parseFloat(zebraLayer.style.width);
  expect(
    parseFloat(bceBand.style.width) + parseFloat(ceBand.style.width),
  ).toBeCloseTo(totalWidth);
});

test('renders a single year axis, between People and Conflicts+Milestones', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );

  expect(container.querySelectorAll('.year-axis-ruler')).toHaveLength(1);
});

test('mouse-dragging the scroll container pans it; releasing stops the pan', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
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

test('dragging the Minimap viewport rect scrolls the container, proportional to the (mocked) track width vs. the timeline width', async () => {
  const { container, findByTestId } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  const track = await findByTestId('minimap-track');
  const rect = await findByTestId('minimap-viewport-rect');
  // Minimap reads scrollLeft from React state (a prop), not a live
  // DOM ref — unlike the plain content-drag test above, so this drag's
  // start position is whatever TimelineCanvas already panned to on mount
  // (DEFAULT_VIEWPORT_START_YEAR), not a value this test can reset via a raw
  // scrollLeft property override.
  const startScrollLeft = scrollContainer.scrollLeft;
  // jsdom never lays anything out, so clientWidth is 0 by default — pinned
  // here the same way the "shared rendered width" test above reads
  // .yearAxis's inline style rather than trusting jsdom layout.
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
    clientX: 500,
    pointerId: 1,
  });
  // Dragged left (toward the timeline's start), away from the mounted
  // viewport's position near the domain's high end — keeps the expected
  // value comfortably inside [0, maxScrollLeft] with no clamping to reason
  // about.
  fireEvent.pointerMove(rect, {
    pointerType: 'mouse',
    clientX: 490,
    pointerId: 1,
  });

  // Mirrors Minimap's handleRectPointerMove formula (a hand-derived
  // expected value, same style as the plain content-drag test above): a
  // small rect move covers a large scrollLeft distance once totalWidth (a
  // multi-millennium timeline) vastly exceeds the 100px mocked track — the
  // whole reason this control exists.
  const rectWidthPx = Math.max(24, (100 / totalWidth) * 100);
  const maxScrollLeft = totalWidth - 100;
  const scrollLeftPerRectPx = maxScrollLeft / (100 - rectWidthPx);
  const expectedScrollLeft = Math.min(
    Math.max(startScrollLeft - 10 * scrollLeftPerRectPx, 0),
    maxScrollLeft,
  );
  expect(scrollContainer.scrollLeft).toBeCloseTo(expectedScrollLeft);

  fireEvent.pointerUp(rect, { pointerType: 'mouse', pointerId: 1 });
  fireEvent.pointerMove(rect, {
    pointerType: 'mouse',
    clientX: 300,
    pointerId: 1,
  });
  expect(scrollContainer.scrollLeft).toBeCloseTo(expectedScrollLeft);
});

test('a mousedown on the scroll container content still pans it — the custom scrollbar is a separate element, not a geometry guard on the same one', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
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
});

test('clicking the Minimap track outside the viewport rect jumps the viewport toward the click position', async () => {
  const { container, findByTestId } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  const track = await findByTestId('minimap-track');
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

  const maxScrollLeft = totalWidth - 200;
  const expectedScrollLeft = Math.min(
    Math.max((100 / 200) * totalWidth - 100, 0),
    maxScrollLeft,
  );
  expect(scrollContainer.scrollLeft).toBeCloseTo(expectedScrollLeft);
});

test('releasing a drag suppresses the click event that follows it', () => {
  const onEntityClick = vi.fn();
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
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
  // Browsers still dispatch a click at release after a drag. Release over a mark
  // to verify that it stays unselected.
  fireEvent.click(line);

  expect(onEntityClick).not.toHaveBeenCalled();
});

test('a click preceded only by sub-threshold pointer jitter still registers', () => {
  const onEntityClick = vi.fn();
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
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
    clientX: 502,
    pointerId: 1,
  });
  fireEvent.pointerUp(scrollContainer, { pointerType: 'mouse', pointerId: 1 });
  fireEvent.click(line);

  expect(onEntityClick).toHaveBeenCalledWith({
    id: 'Q868',
    entityType: 'person',
  });
});

test('touch pointers do not trigger drag-to-pan — native swipe-to-scroll already handles them', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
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

test('a single touch pointer does not start a pinch — zoom only engages once a second concurrent touch is down', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  const initialWidth = personLineWidth(container);

  fireEvent.pointerDown(scrollContainer, {
    pointerType: 'touch',
    pointerId: 1,
    clientX: 400,
    clientY: 300,
  });
  fireEvent.pointerMove(scrollContainer, {
    pointerType: 'touch',
    pointerId: 1,
    clientX: 300,
    clientY: 300,
  });
  fireEvent.pointerUp(scrollContainer, { pointerType: 'touch', pointerId: 1 });

  expect(personLineWidth(container)).toBe(initialWidth);
});

test('a mouse pointer never starts a pinch, even alongside a stray touch pointer id — only two concurrent non-mouse pointers engage it', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  const initialWidth = personLineWidth(container);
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
  fireEvent.pointerUp(scrollContainer, { pointerType: 'mouse', pointerId: 1 });

  expect(scrollContainer.scrollLeft).toBe(140); // drag-to-pan, unaffected by pinch tracking
  expect(personLineWidth(container)).toBe(initialWidth);
});

test('a two-finger touch pinch scales pixelsPerYear by the live distance ratio, committing once the first finger lifts', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  const initialWidth = personLineWidth(container);

  fireEvent.pointerDown(scrollContainer, {
    pointerType: 'touch',
    pointerId: 1,
    clientX: 400,
    clientY: 300,
  });
  fireEvent.pointerDown(scrollContainer, {
    pointerType: 'touch',
    pointerId: 2,
    clientX: 500,
    clientY: 300,
  });
  fireEvent.pointerMove(scrollContainer, {
    pointerType: 'touch',
    pointerId: 1,
    clientX: 350,
    clientY: 300,
  });
  fireEvent.pointerMove(scrollContainer, {
    pointerType: 'touch',
    pointerId: 2,
    clientX: 550,
    clientY: 300,
  });
  // The first finger lifting is gesture end — commits immediately (no
  // rAF-driven animation, unlike button-zoom), so no wait is needed.
  fireEvent.pointerUp(scrollContainer, { pointerType: 'touch', pointerId: 1 });

  expect(personLineWidth(container)).toBeCloseTo(initialWidth * 2);

  fireEvent.pointerUp(scrollContainer, { pointerType: 'touch', pointerId: 2 });
  expect(personLineWidth(container)).toBeCloseTo(initialWidth * 2);
});

test('a two-finger touch pinch pinching inward (fingers moving closer) zooms out', () => {
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  const initialWidth = personLineWidth(container);

  fireEvent.pointerDown(scrollContainer, {
    pointerType: 'touch',
    pointerId: 1,
    clientX: 350,
    clientY: 300,
  });
  fireEvent.pointerDown(scrollContainer, {
    pointerType: 'touch',
    pointerId: 2,
    clientX: 550,
    clientY: 300,
  });
  fireEvent.pointerMove(scrollContainer, {
    pointerType: 'touch',
    pointerId: 1,
    clientX: 400,
    clientY: 300,
  });
  fireEvent.pointerMove(scrollContainer, {
    pointerType: 'touch',
    pointerId: 2,
    clientX: 500,
    clientY: 300,
  });
  fireEvent.pointerUp(scrollContainer, { pointerType: 'touch', pointerId: 2 });

  expect(personLineWidth(container)).toBeCloseTo(initialWidth * 0.5);
});

function personLineWidth(container: HTMLElement): number {
  const [peopleSvg] = Array.from(container.querySelectorAll('svg')) as [
    SVGSVGElement,
  ];
  const line = peopleSvg.querySelector('.d3-line');
  return Number(line?.getAttribute('x2')) - Number(line?.getAttribute('x1'));
}

function conflictLineWidth(container: HTMLElement): number {
  const svgs = Array.from(container.querySelectorAll('svg')).filter(
    (svg) => svg.getAttribute('data-testid') !== 'minimap-ridge',
  );
  const [, conflictsMilestonesSvg] = svgs as [SVGSVGElement, SVGSVGElement];
  const line = conflictsMilestonesSvg.querySelector('.d3-line');
  return Number(line?.getAttribute('x2')) - Number(line?.getAttribute('x1'));
}

function yearAxisDecadeTickPx(container: HTMLElement): number {
  const ruler = container.querySelector('.year-axis-ruler') as HTMLElement;
  return parseFloat(ruler.style.getPropertyValue('--decade-tick-px'));
}

// A single zoom step's exact multiplier, derived the same way TimelineCanvas
// itself computes it (rather than duplicating ZOOM_STEP as a hand-copied
// literal) — 10 is an arbitrary value safely inside pixelsPerYearBounds(0)
// (jsdom's clientWidth), so neither call clamps and the ratio is exact.
const ZOOM_STEP_RATIO = zoomIn(10, 0) / 10;

test('the zoom-in button animates rendered lines wider, landing exactly on the target pixelsPerYear once it resolves; zoom-out narrows them back', async () => {
  const { container, getByLabelText } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );

  const initialWidth = personLineWidth(container);

  fireEvent.click(getByLabelText('Zoom in'));
  await waitOutZoomAnimation();
  const zoomedInWidth = personLineWidth(container);
  expect(zoomedInWidth).toBeCloseTo(initialWidth * ZOOM_STEP_RATIO);

  fireEvent.click(getByLabelText('Zoom out'));
  fireEvent.click(getByLabelText('Zoom out'));
  await waitOutZoomAnimation();
  const zoomedOutWidth = personLineWidth(container);
  expect(zoomedOutWidth).toBeLessThan(zoomedInWidth);
});

test('a second zoom-in click fired while the first animation is still in flight retargets to two compounded steps, not the stale first target', async () => {
  const { container, getByLabelText } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );

  const initialWidth = personLineWidth(container);

  // Fired synchronously back-to-back, before the first click's animation
  // has had a chance to resolve — the second click's retarget must chain
  // off the first click's already-requested target (two full steps
  // compounded), not restart from a stale target or the original start.
  fireEvent.click(getByLabelText('Zoom in'));
  fireEvent.click(getByLabelText('Zoom in'));
  await waitOutZoomAnimation();

  const finalWidth = personLineWidth(container);
  expect(finalWidth).toBeCloseTo(
    initialWidth * ZOOM_STEP_RATIO * ZOOM_STEP_RATIO,
  );
});

test('a zoom animation moves People, Conflicts+Milestones marks, and the Year Axis ticks together, all landing on the same target pixelsPerYear', async () => {
  const { container, getByLabelText } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );

  const initialPersonWidth = personLineWidth(container);
  const initialConflictWidth = conflictLineWidth(container);
  const initialTickPx = yearAxisDecadeTickPx(container);

  fireEvent.click(getByLabelText('Zoom in'));
  await waitOutZoomAnimation();

  expect(personLineWidth(container)).toBeCloseTo(
    initialPersonWidth * ZOOM_STEP_RATIO,
  );
  expect(conflictLineWidth(container)).toBeCloseTo(
    initialConflictWidth * ZOOM_STEP_RATIO,
  );
  expect(yearAxisDecadeTickPx(container)).toBeCloseTo(
    initialTickPx * ZOOM_STEP_RATIO,
  );
});

test("Minimap's viewport rect reflects the new range once a zoom animation settles, not a stale pre-zoom one, even after an interrupted (double-clicked) animation", async () => {
  const { getByLabelText, findByTestId } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  const rect = await findByTestId('minimap-viewport-rect');
  const initialWidthPct = parseFloat(rect.style.width);

  // Two rapid clicks — the second interrupts/retargets the first — so this
  // also covers "immediately after an interrupted animation", not just a
  // single settled zoom.
  fireEvent.click(getByLabelText('Zoom in'));
  fireEvent.click(getByLabelText('Zoom in'));
  await waitOutZoomAnimation();

  expect(parseFloat(rect.style.width)).toBeLessThan(initialWidthPct);
});

test('zooming does not change which entities are rendered — density is gated by fameScoreValues, not pixelsPerYear', () => {
  const lowFamePerson: Person = {
    ...aristotle,
    id: 'Q-low-fame',
    name: 'Low Fame Person',
    fameScore: 76,
  };

  const { container, getByLabelText } = render(
    <TimelineCanvas
      people={[lowFamePerson]}
      conflicts={[]}
      milestones={[]}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );

  expect(container.querySelectorAll('.d3-line')).toHaveLength(0);

  for (let i = 0; i < 5; i++) {
    fireEvent.click(getByLabelText('Zoom in'));
  }

  expect(container.querySelectorAll('.d3-line')).toHaveLength(0);
});

test('a person below fameScoreValues.people is excluded; raising it reveals them', () => {
  const lowFamePerson: Person = {
    ...aristotle,
    id: 'Q-low-fame',
    name: 'Low Fame Person',
    fameScore: 76,
  };

  const { container, rerender } = render(
    <TimelineCanvas
      people={[lowFamePerson]}
      conflicts={[]}
      milestones={[]}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  expect(container.querySelectorAll('.d3-line')).toHaveLength(0);

  rerender(
    <TimelineCanvas
      people={[lowFamePerson]}
      conflicts={[]}
      milestones={[]}
      fameScoreValues={{ ...defaultFameScoreValues, people: 75 }}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  expect(container.querySelectorAll('.d3-line')).toHaveLength(1);
});

test('a person outside an active Occupation Domain filter is excluded; clearing the filter reveals them', () => {
  const { container, rerender } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={[]}
      milestones={[]}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={['science-technology']}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  expect(container.querySelectorAll('.d3-line')).toHaveLength(0);

  rerender(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={[]}
      milestones={[]}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  expect(container.querySelectorAll('.d3-line')).toHaveLength(1);
});

test('an item outside an active Region filter is excluded; clearing the filter reveals it', () => {
  const { container, rerender } = render(
    <TimelineCanvas
      people={[]}
      conflicts={fixtureConflicts}
      milestones={[]}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={['northern-africa']}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  expect(container.querySelectorAll('.d3-line')).toHaveLength(0); // Korean War is tagged eastern-asia, not northern-africa

  rerender(
    <TimelineCanvas
      people={[]}
      conflicts={fixtureConflicts}
      milestones={[]}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={['eastern-asia']}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  expect(container.querySelectorAll('.d3-line')).toHaveLength(1);
});

test('an item with no region tags is excluded once a Region filter is active', () => {
  const { container } = render(
    <TimelineCanvas
      people={[]}
      conflicts={[]}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={['western-europe']}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  expect(container.querySelectorAll('.d3-dot')).toHaveLength(0);
});

test('the People lane defaults its vertical scroll to the bottom (axis-adjacent edge) whenever the visible person set changes', () => {
  const { container, rerender } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  const peopleLane = container.querySelector(
    '[class*="peopleLane"]',
  ) as HTMLElement;
  Object.defineProperty(peopleLane, 'scrollHeight', {
    value: 500,
    configurable: true,
  });
  Object.defineProperty(peopleLane, 'scrollTop', { value: 0, writable: true });

  // Changing the People fame-score floor gives filteredPeople a new
  // reference even though Aristotle still clears it — that's the trigger
  // the scroll-anchor effect keys off.
  rerender(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={{ ...defaultFameScoreValues, people: 80 }}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );

  expect(peopleLane.scrollTop).toBe(500);
});

test('the Conflicts+Milestones lane defaults its vertical scroll to the top (axis-adjacent edge) whenever its visible item set changes', () => {
  const { container, rerender } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );
  const conflictsMilestonesLane = container.querySelector(
    '[class*="conflictsMilestonesLane"]',
  ) as HTMLElement;
  Object.defineProperty(conflictsMilestonesLane, 'scrollTop', {
    value: 300,
    writable: true,
  });

  rerender(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={{ ...defaultFameScoreValues, conflicts: 90 }}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={noopEntityClick}
    />,
  );

  expect(conflictsMilestonesLane.scrollTop).toBe(0);
});

test('clicking a mark reports its entity id/type via onEntityClick, resolved through the delegated listener', () => {
  const onEntityClick = vi.fn();
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={onEntityClick}
    />,
  );

  const line = container.querySelector('.d3-line') as SVGLineElement;
  fireEvent.click(line);

  expect(onEntityClick).toHaveBeenCalledWith({
    id: 'Q868',
    entityType: 'person',
  });
});

test('clicking empty canvas space (no data-entity-id ancestor) does not call onEntityClick', () => {
  const onEntityClick = vi.fn();
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={onEntityClick}
    />,
  );

  const scrollContainer = container.querySelector(
    '[class*="scrollContainer"]',
  ) as HTMLElement;
  fireEvent.click(scrollContainer);

  expect(onEntityClick).not.toHaveBeenCalled();
});

test('a mark with an unrecognized data-entity-type is ignored rather than reported (fails closed, not silently as a milestone)', () => {
  const onEntityClick = vi.fn();
  const { container } = render(
    <TimelineCanvas
      people={fixturePeople}
      conflicts={fixtureConflicts}
      milestones={fixtureMilestones}
      fameScoreValues={defaultFameScoreValues}
      selectedDomains={defaultSelectedDomains}
      selectedRegions={defaultSelectedRegions}
      selectedConflictsMilestonesValues={
        defaultSelectedConflictsMilestonesValues
      }
      onEntityClick={onEntityClick}
    />,
  );

  const line = container.querySelector('.d3-line') as SVGLineElement;
  line.setAttribute('data-entity-type', 'not-a-real-type');
  fireEvent.click(line);

  expect(onEntityClick).not.toHaveBeenCalled();
});

const baseCanvasProps: React.ComponentProps<typeof TimelineCanvas> = {
  people: fixturePeople,
  conflicts: fixtureConflicts,
  milestones: fixtureMilestones,
  fameScoreValues: defaultFameScoreValues,
  selectedDomains: defaultSelectedDomains,
  selectedRegions: defaultSelectedRegions,
  selectedConflictsMilestonesValues: defaultSelectedConflictsMilestonesValues,
  onEntityClick: () => {},
};

function renderCanvas(
  props: Partial<React.ComponentProps<typeof TimelineCanvas>> = {},
) {
  return render(<TimelineCanvas {...baseCanvasProps} {...props} />);
}

test.each([['shiftKey'], ['ctrlKey'], ['metaKey']])(
  'a click with %s held is a plain click',
  (modifier) => {
    const onEntityClick = vi.fn();
    const { container } = renderCanvas({ onEntityClick });

    fireEvent.click(container.querySelector('.d3-line') as SVGLineElement, {
      [modifier]: true,
    });

    expect(onEntityClick).toHaveBeenCalledWith({
      id: 'Q868',
      entityType: 'person',
    });
  },
);

test('draws no Span or Overlap Band for the Selection', () => {
  const { container } = renderCanvas({
    selectedEntity: { id: 'Q868', entityType: 'person' },
    selectedSpan: { startYear: 1900, endYear: 1950 },
  });

  expect(container.querySelector('[data-span-band]')).toBeNull();
  expect(container.querySelector('[data-overlap-band]')).toBeNull();
});

test('the Focus Range names the selected entity span, floored to whole years', () => {
  const { container } = renderCanvas({
    selectedEntity: { id: 'Q868', entityType: 'person' },
    selectedSpan: { startYear: 1769.6, endYear: 1821.4 },
  });

  expect(
    container.querySelector('[aria-hidden="true"]')?.textContent,
  ).toBeTruthy();
  expect(container.textContent).toContain('1769');
  expect(container.textContent).toContain('1821');
});

test('marks the canvas wrapper as docked when a selection is open', () => {
  const { container: closedContainer } = renderCanvas({
    selectedEntity: null,
  });
  expect(closedContainer.querySelector('[data-drawer-open="true"]')).toBeNull();

  const { container: openContainer } = renderCanvas({
    selectedEntity: { id: 'Q868', entityType: 'person' },
  });
  expect(
    openContainer.querySelector('[data-drawer-open="true"]'),
  ).not.toBeNull();
});
