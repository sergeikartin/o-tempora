import { act, cleanup, render } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, expect, test } from 'vitest';
import { EVENT_CATEGORY_GROUP_COLORS } from '../../shared/config';
import type { HistoricalEvent } from '../../shared/types';
import { EventsLane } from './EventsLane';
import { computeRowAssignment } from './map-to-items';
import { buildXScale, type LabelPinningHandle } from './options';

afterEach(cleanup);

const koreanWar: HistoricalEvent = {
  id: 'Q8214',
  slug: 'Q8214',
  name: 'Korean War',
  period: { start: { year: 1950 }, end: { year: 1953 } },
  categoryGroup: 'conflicts',
  regionTags: ['eastern-asia'],
  fameScore: 350,
  tagline: 'war on the Korean peninsula',
};

const battleOfMegiddo: HistoricalEvent = {
  id: 'Q217799',
  slug: 'Q217799',
  name: 'Battle of Megiddo',
  at: { year: -1457 },
  categoryGroup: 'conflicts',
  regionTags: ['western-asia'],
  fameScore: 120,
  tagline: 'ancient battle',
};

const football: HistoricalEvent = {
  id: 'Q2736',
  slug: 'Q2736',
  name: 'association football',
  at: { year: 1863 },
  categoryGroup: 'science-innovation',
  regionTags: [],
  fameScore: 296,
  tagline: 'sport that is practiced between two teams of eleven players',
};

const blackDeath: HistoricalEvent = {
  id: 'Q42005',
  slug: 'Q42005',
  name: 'Black Death',
  period: { start: { year: 1346 }, end: { year: 1353 } },
  categoryGroup: 'science-innovation',
  regionTags: ['western-europe'],
  fameScore: 84,
  tagline: '1346-1353 pandemic in Eurasia and North Africa',
};

const brazil: HistoricalEvent = {
  id: 'Q155',
  slug: 'Q155',
  name: 'Brazil',
  at: { year: 1500 },
  categoryGroup: 'social-culture',
  regionTags: ['northern-america'],
  fameScore: 386,
  tagline: 'country in South America',
};

test('renders a range line for a period-shaped conflict Event', () => {
  const { scale } = buildXScale(2);
  const events = [koreanWar];
  const { container } = render(
    <EventsLane
      events={events}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], events).eventsRowFor}
    />,
  );

  expect(container.querySelectorAll('.d3-line')).toHaveLength(1);
  expect(container.querySelectorAll('.d3-dot')).toHaveLength(0);
  expect(container.querySelector('.d3-range-name')?.textContent).toBe(
    'Korean War',
  );
});

test('renders a point marker for a point-shaped conflict Event', () => {
  const { scale } = buildXScale(2);
  const events = [battleOfMegiddo];
  const { container } = render(
    <EventsLane
      events={events}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], events).eventsRowFor}
    />,
  );

  expect(container.querySelectorAll('.d3-dot')).toHaveLength(1);
  expect(container.querySelectorAll('.d3-line')).toHaveLength(0);
  expect(container.querySelector('.d3-point-name')?.textContent).toBe(
    'Battle of Megiddo',
  );
});

test('renders a point marker for a point Event', () => {
  const { scale } = buildXScale(2);
  const events = [football];
  const { container } = render(
    <EventsLane
      events={events}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], events).eventsRowFor}
    />,
  );

  expect(container.querySelectorAll('.d3-dot')).toHaveLength(1);
  expect(container.querySelector('.d3-point-name')?.textContent).toBe(
    'association football',
  );
});

test('renders a range line, not a point marker, for a period-shaped science-innovation Event', () => {
  const { scale } = buildXScale(2);
  const events = [blackDeath];
  const { container } = render(
    <EventsLane
      events={events}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], events).eventsRowFor}
    />,
  );

  expect(container.querySelectorAll('.d3-line')).toHaveLength(1);
  expect(container.querySelectorAll('.d3-dot')).toHaveLength(0);
  expect(container.querySelector('.d3-range-name')?.textContent).toBe(
    'Black Death',
  );
});

test("a period-shaped Event's range line keeps its categoryGroup color and data-entity-type='event'", () => {
  const { scale } = buildXScale(2);
  const events = [blackDeath];
  const { container } = render(
    <EventsLane
      events={events}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], events).eventsRowFor}
    />,
  );

  const line = container.querySelector('.d3-line');
  expect(line?.getAttribute('stroke')).toBe(
    EVENT_CATEGORY_GROUP_COLORS[blackDeath.categoryGroup],
  );
  expect(line?.getAttribute('data-entity-id')).toBe('Q42005');
  expect(line?.getAttribute('data-entity-type')).toBe('event');
});

test('renders an empty svg when events are empty', () => {
  const { scale } = buildXScale(2);
  const { container } = render(
    <EventsLane
      events={[]}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], []).eventsRowFor}
    />,
  );

  expect(container.querySelectorAll('.d3-line, .d3-dot')).toHaveLength(0);
});

test('range lines and point dots carry data-entity-id and data-entity-type="event"', () => {
  const { scale } = buildXScale(2);
  const events = [koreanWar, battleOfMegiddo];
  const { container } = render(
    <EventsLane
      events={events}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], events).eventsRowFor}
    />,
  );

  const line = container.querySelector('.d3-line');
  expect(line?.getAttribute('data-entity-id')).toBe('Q8214');
  expect(line?.getAttribute('data-entity-type')).toBe('event');

  const dot = container.querySelector('.d3-dot');
  expect(dot?.getAttribute('data-entity-id')).toBe('Q217799');
  expect(dot?.getAttribute('data-entity-type')).toBe('event');
});

test('a non-conflict Event dot carries data-entity-id/data-entity-type="event"', () => {
  const { scale } = buildXScale(2);
  const events = [football];
  const { container } = render(
    <EventsLane
      events={events}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], events).eventsRowFor}
    />,
  );

  const dot = container.querySelector('.d3-dot');
  expect(dot?.getAttribute('data-entity-id')).toBe('Q2736');
  expect(dot?.getAttribute('data-entity-type')).toBe('event');
});

test('no longer renders a native <title> tooltip element — replaced by the click-to-open drawer', () => {
  const { scale } = buildXScale(2);
  const events = [koreanWar, battleOfMegiddo, football];
  const { container } = render(
    <EventsLane
      events={events}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], events).eventsRowFor}
    />,
  );

  expect(container.querySelector('title')).toBeNull();
});

test('every conflicts-group marker (range or point) renders in the conflicts category color', () => {
  const { scale } = buildXScale(2);
  const events = [koreanWar, battleOfMegiddo];
  const { container } = render(
    <EventsLane
      events={events}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], events).eventsRowFor}
    />,
  );

  const line = container.querySelector('.d3-line');
  const dot = container.querySelector('.d3-dot');
  expect(line?.getAttribute('stroke')).toBe(
    EVENT_CATEGORY_GROUP_COLORS.conflicts,
  );
  expect(dot?.getAttribute('fill')).toBe(EVENT_CATEGORY_GROUP_COLORS.conflicts);
});

test('a science-innovation Event marker keeps its own category color, distinct from conflicts', () => {
  const { scale } = buildXScale(2);
  const events = [football];
  const { container } = render(
    <EventsLane
      events={events}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], events).eventsRowFor}
    />,
  );

  const dot = container.querySelector('.d3-dot');
  expect(dot?.getAttribute('fill')).toBe(
    EVENT_CATEGORY_GROUP_COLORS[football.categoryGroup],
  );
  expect(dot?.getAttribute('fill')).not.toBe(
    EVENT_CATEGORY_GROUP_COLORS.conflicts,
  );
});

test('places two non-overlapping entries in the same row, two overlapping entries in different rows', () => {
  const { scale } = buildXScale(2);
  const sameRowEvents = [
    { ...koreanWar, row: 0 },
    { ...football, row: 0 },
  ];
  const { container: sameRow } = render(
    <EventsLane
      events={sameRowEvents}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], sameRowEvents).eventsRowFor}
    />,
  );
  const samePositions = Array.from(
    sameRow.querySelectorAll('.d3-range, .d3-point-group'),
  ).map((el) => el.getAttribute('data-row'));
  expect(new Set(samePositions).size).toBe(1);

  const overlappingEvent: HistoricalEvent = {
    ...football,
    id: 'Q-overlap',
    at: { year: 1951 },
    row: 1,
  };
  const overlappingEvents = [{ ...koreanWar, row: 0 }, overlappingEvent];
  const { container: differentRows } = render(
    <EventsLane
      events={overlappingEvents}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], overlappingEvents).eventsRowFor}
    />,
  );
  const overlappingPositions = Array.from(
    differentRows.querySelectorAll('.d3-range, .d3-point-group'),
  ).map((el) => el.getAttribute('data-row'));
  expect(new Set(overlappingPositions).size).toBe(2);
});

test('events from different category groups compete for the same rows by fameScore — the more famous of two time-overlapping items lands in row 0', () => {
  const { scale } = buildXScale(2);
  const famousConflict: HistoricalEvent = {
    ...koreanWar,
    id: 'Q-famous-conflict',
    fameScore: 999,
    row: 0,
  };
  const obscureEvent: HistoricalEvent = {
    ...football,
    id: 'Q-obscure-event',
    at: { year: 1951 },
    fameScore: 1,
    row: 1,
  };
  const events = [famousConflict, obscureEvent];

  const { container } = render(
    <EventsLane
      events={events}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], events).eventsRowFor}
    />,
  );

  const famousRange = container.querySelector('.d3-range');
  const obscurePoint = Array.from(
    container.querySelectorAll('.d3-point-group'),
  ).find(
    (el) => el.querySelector('[data-entity-id="Q-obscure-event"]') !== null,
  );
  expect(famousRange?.getAttribute('data-row')).toBe('0');
  expect(obscurePoint?.getAttribute('data-row')).not.toBe('0');
});

test("stacks two events in the same year onto different rows, moving each row's dot and label down together", () => {
  const { scale } = buildXScale(2);
  const sameYear: HistoricalEvent = {
    ...brazil,
    id: 'Q999',
    at: { year: football.at.year },
    row: 1,
  };
  const events = [{ ...football, row: 0 }, sameYear];
  const { container } = render(
    <EventsLane
      events={events}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], events).eventsRowFor}
    />,
  );

  const dotYs = Array.from(container.querySelectorAll('.d3-dot')).map((el) =>
    el.getAttribute('cy'),
  );
  expect(new Set(dotYs).size).toBe(2);

  const labelYs = Array.from(container.querySelectorAll('.d3-point-name')).map(
    (el) => el.getAttribute('y'),
  );
  expect(new Set(labelYs).size).toBe(2);
});

test('adopts a prerendered, unbound .d3-point-group node instead of destroying and recreating it', async () => {
  const { scale } = buildXScale(2);
  const events = [football];
  const { eventsRowFor } = computeRowAssignment([], events);

  const reference = render(
    <EventsLane events={events} xScale={scale} eventsRowFor={eventsRowFor} />,
  );
  const referenceDot = reference.container.querySelector('.d3-dot');
  const expectedCx = referenceDot?.getAttribute('cx');
  const expectedCy = referenceDot?.getAttribute('cy');
  reference.unmount();

  const { container, rerender } = render(
    <EventsLane events={[]} xScale={scale} eventsRowFor={eventsRowFor} />,
  );
  const pointsGroup = container.querySelector('g.points') as SVGGElement;
  pointsGroup.insertAdjacentHTML(
    'beforeend',
    `<g class="d3-point-group" style="opacity: 1">
      <rect class="d3-hit" data-entity-id="${football.id}" data-entity-type="event"></rect>
      <circle class="d3-dot-halo"></circle>
      <circle class="d3-dot" cx="-999" cy="-999" data-entity-id="${football.id}" data-entity-type="event"></circle>
      <text class="d3-point-name" x="-999" y="-999" data-entity-id="${football.id}" data-entity-type="event">${football.name}</text>
    </g>`,
  );
  const prerenderedNode = pointsGroup.querySelector(
    '.d3-point-group',
  ) as HTMLElement;
  prerenderedNode.setAttribute('data-test-marker', 'prerendered');

  rerender(
    <EventsLane events={events} xScale={scale} eventsRowFor={eventsRowFor} />,
  );

  expect(container.querySelector('[data-test-marker="prerendered"]')).toBe(
    prerenderedNode,
  );
  expect(container.querySelectorAll('.d3-point-group')).toHaveLength(1);
  expect(prerenderedNode.style.opacity).not.toBe('0');

  const dot = prerenderedNode.querySelector('.d3-dot') as SVGCircleElement;
  expect(dot.getAttribute('cx')).toBe(expectedCx);

  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(dot.getAttribute('cy')).toBe(expectedCy);
});

test('relative row order between events is preserved when a third, more-famous, overlapping item is filtered out', () => {
  const { scale } = buildXScale(2);
  const famousConflict: HistoricalEvent = {
    ...koreanWar,
    id: 'Q-famous',
    fameScore: 999,
    row: 0,
  };
  const midEvent: HistoricalEvent = {
    ...football,
    id: 'Q-mid',
    at: { year: 1951 },
    fameScore: 500,
    row: 1,
  };
  const obscureEvent: HistoricalEvent = {
    ...football,
    id: 'Q-obscure',
    at: { year: 1952 },
    fameScore: 1,
    row: 2,
  };
  const { eventsRowFor } = computeRowAssignment(
    [],
    [famousConflict, midEvent, obscureEvent],
  );

  const { container } = render(
    <EventsLane
      events={[midEvent, obscureEvent]}
      xScale={scale}
      eventsRowFor={eventsRowFor}
    />,
  );

  const midRow = container
    .querySelector('[data-entity-id="Q-mid"]')
    ?.closest('.d3-point-group')
    ?.getAttribute('data-row');
  const obscureRow = container
    .querySelector('[data-entity-id="Q-obscure"]')
    ?.closest('.d3-point-group')
    ?.getAttribute('data-row');
  expect(Number(midRow)).toBeLessThan(Number(obscureRow));
});

test('a range label whose bar began left of the viewport is pinned to the viewport edge, then restored', () => {
  const { scale } = buildXScale(2);
  const longWar: HistoricalEvent = {
    ...koreanWar,
    id: 'Q-long',
    name: 'Hundred Years War of Succession',
    period: { start: { year: 1000 }, end: { year: 1900 } },
  };
  const events = [longWar];
  const ref = createRef<LabelPinningHandle>();
  const { container } = render(
    <EventsLane
      ref={ref}
      events={events}
      xScale={scale}
      eventsRowFor={computeRowAssignment([], events).eventsRowFor}
    />,
  );
  const label = container.querySelector('.d3-range-name');
  const startX = Number(label?.getAttribute('x'));
  const lineXs = () =>
    Array.from(label?.querySelectorAll('tspan') ?? []).map((line) =>
      Number(line.getAttribute('x')),
    );

  act(() => ref.current?.pinLabelsToViewport(startX + 20));
  expect(Number(label?.getAttribute('x'))).toBeGreaterThan(startX + 20);
  const pinnedX = Number(label?.getAttribute('x'));
  expect(lineXs().every((x) => x === pinnedX)).toBe(true);

  act(() => ref.current?.pinLabelsToViewport(0));
  expect(Number(label?.getAttribute('x'))).toBe(startX);
  expect(lineXs().every((x) => x === startX)).toBe(true);
});
