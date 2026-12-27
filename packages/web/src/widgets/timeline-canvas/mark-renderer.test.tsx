import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import type { Conflict, Person } from '../../shared/types';
import { ConflictsMilestonesLane } from './ConflictsMilestonesLane';
import cmStyles from './ConflictsMilestonesLane.module.css';
import {
  buildPersonLayout,
  buildRangeAndPointLayout,
  computeRowAssignment,
  type PersonLayout,
  type PointLayout,
  type RangeLayout,
} from './map-to-items';
import {
  PERSON_MARK,
  POINT_MARK,
  RANGE_MARK,
  renderMarksHtml,
  syncMarkJoin,
  syncSelectionHighlight,
  zoomCounterScaleSelector,
} from './mark-renderer';
import { buildXScale, HIT_AREA_PADDING_PX } from './options';
import { PeopleLane } from './PeopleLane';
import peopleStyles from './PeopleLane.module.css';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

const fakeStyles = {
  hitArea: 'hitArea-css',
  lineHalo: 'lineHalo-css',
  line: 'line-css',
  approxDots: 'approxDots-css',
  name: 'name-css',
  dotHalo: 'dotHalo-css',
  dot: 'dot-css',
  label: 'label-css',
  searchHighlight: 'highlight-css',
  searchHighlightLabel: 'highlight-label-css',
};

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

const koreanWar: Conflict = {
  id: 'Q8214',
  slug: 'Q8214',
  name: 'Korean War',
  period: { start: { year: 1950 }, end: { year: 1953 } },
  regionTags: ['eastern-asia'],
  fameScore: 350,
  tagline: 'war on the Korean peninsula',
};

const battleOfMegiddo: Conflict = {
  id: 'Q217799',
  slug: 'Q217799',
  name: 'Battle of Megiddo',
  at: { year: -1457 },
  regionTags: ['western-asia'],
  fameScore: 120,
  tagline: 'ancient battle',
};

const samplePerson: PersonLayout = {
  id: 'p1',
  name: 'Alpha',
  x1: 10,
  x2: 50,
  hitX2: 60,
  labelWidthPx: 40,
  labelRoomX2: Number.POSITIVE_INFINITY,
  labelY: 80,
  lineY: 96,
  fill: 'red',
};

const sampleRange: RangeLayout = {
  id: 'r1',
  kind: 'conflict',
  name: 'Hundred Years War',
  lines: ['Hundred', 'Years War'],
  x1: 20,
  x2: 120,
  hitX1: 20,
  hitX2: 120,
  labelWidthPx: 80,
  labelRoomX2: Number.POSITIVE_INFINITY,
  row: 0,
  markerY: 30,
  labelY: 37,
  fill: 'crimson',
};

const samplePoint: PointLayout = {
  id: 'pt1',
  kind: 'milestone',
  lines: ['Printing', 'Press'],
  x: 100,
  hitX1: 95,
  hitX2: 180,
  row: 1,
  markerY: 40,
  fill: 'teal',
};

function mountSvg(groupClass: string): SVGSVGElement {
  document.body.innerHTML = `<svg><g class="${groupClass}"></g></svg>`;
  return document.querySelector('svg') as unknown as SVGSVGElement;
}

function parseFragment(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  return container;
}

// Compares shape only — tag, literal marker classes, and which attrs are set
// — never CSS-Module hashed classes or `style` (opacity/transition-only).
function markShape(el: Element): unknown {
  return {
    tag: el.tagName.toLowerCase(),
    classes: Array.from(el.classList)
      .filter((c) => !c.startsWith('_'))
      .sort(),
    attrs: Array.from(el.attributes)
      .map((a) => a.name)
      .filter((name) => name !== 'style' && name !== 'class')
      .sort(),
    children: Array.from(el.children).map(markShape),
  };
}

describe('syncMarkJoin', () => {
  test('attaches hit, halo, line, and label attrs for a person mark', () => {
    const svg = mountSvg('people');
    syncMarkJoin(svg, PERSON_MARK, [samplePerson], fakeStyles);

    const line = svg.querySelector('.d3-line');
    expect(line?.getAttribute('x1')).toBe('10');
    expect(line?.getAttribute('x2')).toBe('50');
    expect(line?.getAttribute('y1')).toBe('96');
    expect(line?.getAttribute('stroke')).toBe('red');
    expect(line?.getAttribute('data-entity-id')).toBe('p1');
    expect(line?.getAttribute('data-entity-type')).toBe('person');

    const hit = svg.querySelector('.d3-hit');
    expect(hit?.getAttribute('x')).toBe(String(10 - HIT_AREA_PADDING_PX));
    expect(hit?.getAttribute('width')).toBe(
      String(60 - 10 + HIT_AREA_PADDING_PX * 2),
    );

    const name = svg.querySelector('.d3-name');
    expect(name?.textContent).toBe('Alpha');
    expect(name?.getAttribute('x')).toBe('10');

    const group = svg.querySelector('.d3-person');
    expect(group?.getAttribute('role')).toBe('link');
    expect(group?.getAttribute('tabindex')).toBe('0');
    expect(group?.getAttribute('aria-label')).toBe('Alpha');
    expect(group?.getAttribute('data-entity-id')).toBe('p1');
    expect(group?.getAttribute('data-entity-type')).toBe('person');
  });

  test('renders multi-line tspans with preserved trailing spaces for range and point marks', () => {
    const rangeSvg = mountSvg('ranges');
    syncMarkJoin(rangeSvg, RANGE_MARK, [sampleRange], fakeStyles);
    const rangeTspans = rangeSvg.querySelectorAll('.d3-range-name tspan');
    expect(rangeTspans).toHaveLength(2);
    expect(rangeSvg.querySelector('.d3-range-name')?.textContent).toBe(
      'Hundred Years War',
    );
    expect(rangeSvg.querySelector('.d3-range')?.getAttribute('data-row')).toBe(
      '0',
    );

    const pointSvg = mountSvg('points');
    syncMarkJoin(pointSvg, POINT_MARK, [samplePoint], fakeStyles);
    const pointTspans = pointSvg.querySelectorAll('.d3-point-name tspan');
    expect(pointTspans).toHaveLength(2);
    expect(pointSvg.querySelector('.d3-point-name')?.textContent).toBe(
      'Printing Press',
    );
    expect(
      pointSvg.querySelector('.d3-point-group')?.getAttribute('data-row'),
    ).toBe('1');
  });

  test('adopts a prerendered, unbound node instead of destroying and recreating it', () => {
    const svg = mountSvg('people');
    const group = svg.querySelector('g.people') as SVGGElement;
    group.innerHTML = renderMarksHtml(PERSON_MARK, [samplePerson], fakeStyles);
    const prerenderedNode = group.querySelector('.d3-person') as HTMLElement;
    prerenderedNode.setAttribute('data-test-marker', 'prerendered');

    syncMarkJoin(svg, PERSON_MARK, [samplePerson], fakeStyles);

    expect(svg.querySelector('[data-test-marker="prerendered"]')).toBe(
      prerenderedNode,
    );
    expect(svg.querySelectorAll('.d3-person')).toHaveLength(1);
    expect(prerenderedNode.style.opacity).not.toBe('0');
  });

  test('removes a mark no longer present in layout', async () => {
    const svg = mountSvg('people');
    syncMarkJoin(svg, PERSON_MARK, [samplePerson], fakeStyles);
    expect(svg.querySelectorAll('.d3-person')).toHaveLength(1);

    syncMarkJoin(svg, PERSON_MARK, [], fakeStyles);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(svg.querySelectorAll('.d3-person')).toHaveLength(0);
  });

  test('interrupts an in-flight exit and restores opacity/pointer-events when a point mark re-enters', async () => {
    const svg = mountSvg('points');
    syncMarkJoin(svg, POINT_MARK, [samplePoint], fakeStyles);
    const node = svg.querySelector('.d3-point-group') as SVGGElement;

    // Begin exit, then immediately re-enter before exit completes.
    syncMarkJoin(svg, POINT_MARK, [], fakeStyles);
    expect(node.style.pointerEvents).toBe('none');

    syncMarkJoin(svg, POINT_MARK, [samplePoint], fakeStyles);
    expect(node.style.opacity).toBe('1');
    expect(node.style.pointerEvents).toBe('');

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(svg.querySelectorAll('.d3-point-group')).toHaveLength(1);
  });

  test('shifts a point mark row via a group-level translate(0, dy) transform rather than attribute transitions', () => {
    const svg = mountSvg('points');
    syncMarkJoin(svg, POINT_MARK, [samplePoint], fakeStyles);

    const moved: PointLayout = { ...samplePoint, row: 2, markerY: 70 };
    syncMarkJoin(svg, POINT_MARK, [moved], fakeStyles);

    const group = svg.querySelector('.d3-point-group');
    const dot = svg.querySelector('.d3-dot');
    expect(dot?.getAttribute('cy')).toBe('70');
    expect(group?.getAttribute('transform')).toBe('translate(0, -30)');
  });
});

describe('syncSelectionHighlight', () => {
  test('lazily creates missing halos behind real marks and toggles highlight classes across line and point marks', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.innerHTML = `<g class="ranges">${renderMarksHtml(RANGE_MARK, [sampleRange], fakeStyles)}</g><g class="points">${renderMarksHtml(POINT_MARK, [samplePoint], fakeStyles)}</g>`;
    document.body.appendChild(svg);

    // Prerendered HTML omits halos on first paint.
    expect(svg.querySelector('.d3-line-halo')).toBeNull();
    expect(svg.querySelector('.d3-dot-halo')).toBeNull();

    syncSelectionHighlight(svg, [RANGE_MARK, POINT_MARK], fakeStyles, [
      sampleRange.id,
      samplePoint.id,
    ]);

    const rangeGroup = svg.querySelector('.d3-range') as Element;
    const lineHalo = rangeGroup.querySelector('.d3-line-halo');
    expect(lineHalo?.getAttribute('x1')).toBe('20');
    expect(lineHalo?.getAttribute('x2')).toBe('120');
    expect(lineHalo?.getAttribute('data-entity-id')).toBe(sampleRange.id);
    // Paint order: halo sits immediately before the real mark.
    const rangeClasses = Array.from(rangeGroup.children).map((el) =>
      el.getAttribute('class'),
    );
    expect(
      rangeClasses.indexOf('d3-line-halo lineHalo-css highlight-css'),
    ).toBe(rangeClasses.indexOf('d3-line line-css highlight-css') - 1);

    const pointGroup = svg.querySelector('.d3-point-group') as Element;
    const dotHalo = pointGroup.querySelector('.d3-dot-halo');
    expect(dotHalo?.getAttribute('cx')).toBe('100');
    expect(dotHalo?.getAttribute('cy')).toBe('40');
    expect(dotHalo?.classList.contains('highlight-css')).toBe(true);
    expect(
      pointGroup
        .querySelector('.d3-point-name')
        ?.classList.contains('highlight-label-css'),
    ).toBe(true);

    // Calling again does not duplicate halos, and clearing removes highlights.
    syncSelectionHighlight(svg, [RANGE_MARK, POINT_MARK], fakeStyles, [
      sampleRange.id,
    ]);
    expect(rangeGroup.querySelectorAll('.d3-line-halo')).toHaveLength(1);
    expect(dotHalo?.classList.contains('highlight-css')).toBe(false);

    syncSelectionHighlight(svg, [RANGE_MARK, POINT_MARK], fakeStyles, []);
    expect(lineHalo?.classList.contains('highlight-css')).toBe(false);
  });

  test('no-ops halo creation for an id with no matching mark', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.innerHTML = `<g class="people">${renderMarksHtml(PERSON_MARK, [samplePerson], fakeStyles)}</g>`;
    document.body.appendChild(svg);

    syncSelectionHighlight(svg, [PERSON_MARK], fakeStyles, ['missing']);
    expect(svg.querySelector('.d3-line-halo')).toBeNull();
  });
});

test('zoomCounterScaleSelector combines all counter-scaled selectors for the given descriptors', () => {
  expect(zoomCounterScaleSelector([PERSON_MARK])).toBe(
    '.d3-name-zoom, .d3-approx-zoom',
  );
  expect(zoomCounterScaleSelector([RANGE_MARK, POINT_MARK])).toBe(
    '.d3-range-name-zoom, .d3-approx-zoom, .d3-point-name-zoom, .d3-dot, .d3-dot-halo',
  );
});

describe('approximate date outward tapering dots', () => {
  test('renders 3 outward dots on approximate period edges and matches prerender HTML', () => {
    const buddha: Person = {
      ...aristotle,
      id: 'Q9441',
      slug: 'gautama-buddha',
      name: 'Gautama Buddha',
      lifespan: {
        start: { year: -562, approximate: true },
        end: { year: -482, approximate: true },
      },
    };
    const { scale } = buildXScale(2);
    const { personRowFor } = computeRowAssignment([buddha], [], []);
    const layout = buildPersonLayout([buddha], scale, personRowFor);

    const templated = parseFragment(
      renderMarksHtml(PERSON_MARK, layout, peopleStyles),
    ).querySelector('.d3-person');
    const { container } = render(
      <PeopleLane
        people={[buddha]}
        xScale={scale}
        personRowFor={personRowFor}
      />,
    );
    const live = container.querySelector('.d3-person');

    expect(markShape(templated as Element)).toEqual(markShape(live as Element));
    expect(live?.querySelectorAll('.d3-approx-tail')).toHaveLength(2);
    expect(live?.querySelectorAll('.d3-approx-dots circle')).toHaveLength(6);
  });

  test('renders symmetrical 3-dot tails on approximate point marks and shifts the label right', () => {
    const approxPoint: PointLayout = { ...samplePoint, approximate: true };
    const svg = mountSvg('points');
    syncMarkJoin(svg, POINT_MARK, [approxPoint], fakeStyles);

    expect(svg.querySelectorAll('.d3-approx-tail')).toHaveLength(1);
    expect(svg.querySelectorAll('.d3-approx-dots circle')).toHaveLength(6);
    expect(Number(svg.querySelector('.d3-point-name')?.getAttribute('x'))).toBe(
      approxPoint.x + 28,
    );
  });
});

describe('renderMarksHtml structural equivalence with live lane joins', () => {
  test('renderMarksHtml contains real content, not an empty shell', () => {
    const { scale } = buildXScale(2);
    const { personRowFor, eventsRowFor } = computeRowAssignment(
      [aristotle],
      [koreanWar],
      [],
    );
    const personLayout = buildPersonLayout([aristotle], scale, personRowFor);
    const { rangeLayout } = buildRangeAndPointLayout(
      [koreanWar],
      [],
      scale,
      eventsRowFor,
    );

    expect(renderMarksHtml(PERSON_MARK, personLayout, peopleStyles)).toContain(
      'Aristotle',
    );
    expect(renderMarksHtml(RANGE_MARK, rangeLayout, cmStyles)).toContain(
      'Korean War',
    );
  });

  test('a person mark matches PeopleLane', () => {
    const people = [aristotle];
    const { scale } = buildXScale(2);
    const { personRowFor } = computeRowAssignment(people, [], []);
    const layout = buildPersonLayout(people, scale, personRowFor);

    const templated = parseFragment(
      renderMarksHtml(PERSON_MARK, layout, peopleStyles),
    ).querySelector('.d3-person');
    expect(templated).toBeTruthy();

    const { container } = render(
      <PeopleLane people={people} xScale={scale} personRowFor={personRowFor} />,
    );
    const live = container.querySelector('.d3-person');
    expect(live).toBeTruthy();

    expect(markShape(templated as Element)).toEqual(markShape(live as Element));
    expect(templated?.querySelector('.d3-name')?.textContent).toBe(
      live?.querySelector('.d3-name')?.textContent,
    );
  });

  test('a range mark (a Conflict period) matches ConflictsMilestonesLane', () => {
    const conflicts = [koreanWar];
    const { scale } = buildXScale(2);
    const { eventsRowFor } = computeRowAssignment([], conflicts, []);
    const { rangeLayout } = buildRangeAndPointLayout(
      conflicts,
      [],
      scale,
      eventsRowFor,
    );

    const templated = parseFragment(
      renderMarksHtml(RANGE_MARK, rangeLayout, cmStyles),
    ).querySelector('.d3-range');
    expect(templated).toBeTruthy();

    const { container } = render(
      <ConflictsMilestonesLane
        conflicts={conflicts}
        milestones={[]}
        xScale={scale}
        eventsRowFor={eventsRowFor}
      />,
    );
    const live = container.querySelector('.d3-range');
    expect(live).toBeTruthy();

    expect(markShape(templated as Element)).toEqual(markShape(live as Element));
    expect(templated?.querySelector('.d3-range-name')?.textContent).toBe(
      live?.querySelector('.d3-range-name')?.textContent,
    );
  });

  test('a point mark (a ConflictEvent) matches ConflictsMilestonesLane', () => {
    const conflicts = [battleOfMegiddo];
    const { scale } = buildXScale(2);
    const { eventsRowFor } = computeRowAssignment([], conflicts, []);
    const { pointLayout } = buildRangeAndPointLayout(
      conflicts,
      [],
      scale,
      eventsRowFor,
    );

    const templated = parseFragment(
      renderMarksHtml(POINT_MARK, pointLayout, cmStyles),
    ).querySelector('.d3-point-group');
    expect(templated).toBeTruthy();

    const { container } = render(
      <ConflictsMilestonesLane
        conflicts={conflicts}
        milestones={[]}
        xScale={scale}
        eventsRowFor={eventsRowFor}
      />,
    );
    const live = container.querySelector('.d3-point-group');
    expect(live).toBeTruthy();

    expect(markShape(templated as Element)).toEqual(markShape(live as Element));
    expect(templated?.querySelector('.d3-point-name')?.textContent).toBe(
      live?.querySelector('.d3-point-name')?.textContent,
    );
  });
});
