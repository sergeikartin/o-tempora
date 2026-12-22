import { cleanup, render } from '@testing-library/react';
import * as d3 from 'd3';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, test } from 'vitest';
import {
  AXIS_HEIGHT,
  MIN_DECADE_LABEL_SPACING_PX,
  PAN_MIN_YEAR,
  RULER_HEIGHT,
} from '../config';
import { YearAxis } from './YearAxis';

afterEach(cleanup);

function scaleFor(domainStart: number, domainEnd: number, width = 2000) {
  return d3.scaleLinear().domain([domainStart, domainEnd]).range([0, width]);
}

function formatYearLike(year: number): string {
  return year <= 0 ? `${1 - year} BCE` : `${year}`;
}

test('the ruler bar renders as a single element (tick marks are CSS, not per-tick DOM nodes)', () => {
  const { container } = render(
    <YearAxis
      xScale={scaleFor(1000, 3000, 20000)}
      visibleStartYear={1750}
      visibleEndYear={1950}
    />,
  );

  expect(container.querySelectorAll('.year-axis-ruler')).toHaveLength(1);
});

test('the ruler bar exposes tick spacing as CSS custom properties, derived from pixels-per-year', () => {
  const { container } = render(
    <YearAxis
      xScale={scaleFor(0, 1000, 10000)}
      visibleStartYear={100}
      visibleEndYear={300}
    />,
  );

  const ruler = container.querySelector('.year-axis-ruler') as HTMLElement;
  expect(ruler.style.getPropertyValue('--decade-tick-px')).toBe('100px');
  expect(ruler.style.getPropertyValue('--century-tick-px')).toBe('1000px');
});

test('renders one label per decade within the visible range, none outside it', () => {
  const { container } = render(
    <YearAxis
      xScale={scaleFor(1000, 3000, 20000)}
      visibleStartYear={1750}
      visibleEndYear={1950}
    />,
  );

  const labels = Array.from(container.querySelectorAll('.year-axis-label')).map(
    (el) => el.textContent,
  );
  expect(labels).toHaveLength(21);
  expect(labels[0]).toBe(formatYearLike(1750));
  expect(labels.at(-1)).toBe(formatYearLike(1950));
});

test('century labels (year % 100 === 0) get a distinguishing class; other decades do not', () => {
  const { container } = render(
    <YearAxis
      xScale={scaleFor(1000, 3000, 20000)}
      visibleStartYear={1750}
      visibleEndYear={1950}
    />,
  );

  const labelFor = (year: number) =>
    Array.from(container.querySelectorAll('.year-axis-label')).find(
      (el) => el.textContent === formatYearLike(year),
    );

  expect(labelFor(1800)?.classList.contains('year-axis-label-century')).toBe(
    true,
  );
  expect(labelFor(1810)?.classList.contains('year-axis-label-century')).toBe(
    false,
  );
});

test('labels render BCE-suffixed years for BCE, plain years for CE, not signed integers', () => {
  const { container } = render(
    <YearAxis
      xScale={scaleFor(-1000, 1000, 20000)}
      visibleStartYear={-150}
      visibleEndYear={50}
    />,
  );

  const labels = Array.from(container.querySelectorAll('.year-axis-label')).map(
    (el) => el.textContent,
  );
  expect(labels.length).toBeGreaterThan(0);
  expect(labels.every((text) => /^\d+( BCE)?$/.test(text ?? ''))).toBe(true);
  expect(labels.some((text) => text?.endsWith('BCE'))).toBe(true);
});

test('decade labels are omitted (century labels still render) once zoomed out past the readable spacing threshold', () => {
  const pixelsPerYear = (MIN_DECADE_LABEL_SPACING_PX - 1) / 10;
  const { container } = render(
    <YearAxis
      xScale={scaleFor(1000, 3000, 2000 * pixelsPerYear)}
      visibleStartYear={1750}
      visibleEndYear={1950}
    />,
  );

  const labels = Array.from(container.querySelectorAll('.year-axis-label')).map(
    (el) => el.textContent,
  );
  expect(labels).toContain(formatYearLike(1800));
  expect(labels).not.toContain(formatYearLike(1810));
});

test('labels stay visible at spacing above the threshold', () => {
  const pixelsPerYear = (MIN_DECADE_LABEL_SPACING_PX + 10) / 10;
  const { container } = render(
    <YearAxis
      xScale={scaleFor(1000, 3000, 2000 * pixelsPerYear)}
      visibleStartYear={1750}
      visibleEndYear={1950}
    />,
  );

  const labels = Array.from(container.querySelectorAll('.year-axis-label')).map(
    (el) => el.textContent,
  );
  expect(labels).toContain(formatYearLike(1810));
});

test('BCE decade/century labels are round historical numbers, not round astronomical ones', () => {
  const { container } = render(
    <YearAxis
      xScale={scaleFor(-1000, 1000, 20000)}
      visibleStartYear={-250}
      visibleEndYear={50}
    />,
  );

  const labels = Array.from(container.querySelectorAll('.year-axis-label')).map(
    (el) => el.textContent,
  );
  expect(labels).toContain('100 BCE');
  expect(labels).toContain('200 BCE');
  expect(labels).toContain('10 BCE');
  expect(labels).toContain('20 BCE');
  expect(labels).not.toContain('101 BCE');
  expect(labels).not.toContain('201 BCE');
  expect(labels).not.toContain('11 BCE');
  expect(labels).not.toContain('21 BCE');
});

test('the "1 BCE" era-boundary label renders (at astronomical year 0) and is treated as a century-tier label', () => {
  const { container } = render(
    <YearAxis
      xScale={scaleFor(-1000, 1000, 20000)}
      visibleStartYear={-50}
      visibleEndYear={50}
    />,
  );

  const labelFor = (text: string) =>
    Array.from(container.querySelectorAll('.year-axis-label')).find(
      (el) => el.textContent === text,
    );

  expect(labelFor('1 BCE')).toBeDefined();
  expect(labelFor('1 BCE')?.classList.contains('year-axis-label-century')).toBe(
    true,
  );
  expect(labelFor('1')).toBeUndefined();
});

test('a BCE century label (e.g. "100 BCE") gets the century-tier distinguishing class', () => {
  const { container } = render(
    <YearAxis
      xScale={scaleFor(-1000, 1000, 20000)}
      visibleStartYear={-150}
      visibleEndYear={50}
    />,
  );

  const labelFor = (text: string) =>
    Array.from(container.querySelectorAll('.year-axis-label')).find(
      (el) => el.textContent === text,
    );

  expect(
    labelFor('100 BCE')?.classList.contains('year-axis-label-century'),
  ).toBe(true);
  expect(
    labelFor('20 BCE')?.classList.contains('year-axis-label-century'),
  ).toBe(false);
});

test("labels never render past the scale's own domain, even when visibleEndYear is buffered past it", () => {
  const { container } = render(
    <YearAxis
      xScale={scaleFor(1000, 2026, 20000)}
      visibleStartYear={1950}
      visibleEndYear={2040}
    />,
  );

  const labels = Array.from(container.querySelectorAll('.year-axis-label')).map(
    (el) => el.textContent,
  );
  expect(labels).not.toContain(formatYearLike(2030));
  expect(labels).not.toContain(formatYearLike(2040));
});

test('a domain spanning the BCE/CE boundary renders two independently-phased ruler regions', () => {
  const { container } = render(
    <YearAxis
      xScale={scaleFor(-1000, 1000, 20000)}
      visibleStartYear={-150}
      visibleEndYear={50}
    />,
  );

  const bceRuler = container.querySelector(
    '.year-axis-ruler-bce',
  ) as HTMLElement;
  const ceRuler = container.querySelector('.year-axis-ruler') as HTMLElement;
  expect(bceRuler).toBeTruthy();
  expect(ceRuler).toBeTruthy();
  expect(
    parseFloat(bceRuler.style.width) + parseFloat(ceRuler.style.width),
  ).toBeCloseTo(20000);
  expect(bceRuler.style.getPropertyValue('--decade-tick-offset-px')).not.toBe(
    ceRuler.style.getPropertyValue('--decade-tick-offset-px'),
  );
});

test("a BCE decade label sits exactly on the BCE ruler region's own tick grid", () => {
  const domainStart = PAN_MIN_YEAR - 1000;
  const { container } = render(
    <YearAxis
      xScale={scaleFor(domainStart, domainStart + 2000, 20000)}
      visibleStartYear={-150}
      visibleEndYear={50}
    />,
  );

  const label = Array.from(container.querySelectorAll('.year-axis-label')).find(
    (el) => el.textContent === '10 BCE',
  ) as HTMLElement;
  const bceRuler = container.querySelector(
    '.year-axis-ruler-bce',
  ) as HTMLElement;
  const decadeOffsetPx = parseFloat(
    bceRuler.style.getPropertyValue('--decade-tick-offset-px'),
  );
  const decadeSpacingPx = parseFloat(
    bceRuler.style.getPropertyValue('--decade-tick-px'),
  );

  const labelX = parseFloat(label.style.left);
  const distanceFromNearestTick =
    (((labelX - decadeOffsetPx) % decadeSpacingPx) + decadeSpacingPx) %
    decadeSpacingPx;
  expect(distanceFromNearestTick).toBeCloseTo(0, 5);
});

test("a CE decade label sits exactly on the CE ruler region's own tick grid", () => {
  const xScale = scaleFor(-1000, 3000, 40000);
  const { container } = render(
    <YearAxis xScale={xScale} visibleStartYear={1750} visibleEndYear={1950} />,
  );

  const label = Array.from(container.querySelectorAll('.year-axis-label')).find(
    (el) => el.textContent === '1900',
  ) as HTMLElement;
  const bceRuler = container.querySelector(
    '.year-axis-ruler-bce',
  ) as HTMLElement;
  const ceRuler = container.querySelector('.year-axis-ruler') as HTMLElement;
  const ceRulerLeft = parseFloat(bceRuler.style.width);
  const centuryOffsetPx = parseFloat(
    ceRuler.style.getPropertyValue('--century-tick-offset-px'),
  );
  const centurySpacingPx = parseFloat(
    ceRuler.style.getPropertyValue('--century-tick-px'),
  );

  const labelXInCeRuler = parseFloat(label.style.left) - ceRulerLeft;
  const distanceFromNearestTick =
    (((labelXInCeRuler - centuryOffsetPx) % centurySpacingPx) +
      centurySpacingPx) %
    centurySpacingPx;
  expect(distanceFromNearestTick).toBeCloseTo(0, 5);
});

test('arbitrary CE lifespan domain aligns decade and century ticks to labels', () => {
  // Leonardo da Vinci lifespan-fitted domain [1445, 1525] over 800px (10px/yr)
  const { container } = render(
    <YearAxis
      xScale={scaleFor(1445, 1525, 800)}
      visibleStartYear={1445}
      visibleEndYear={1525}
    />,
  );

  const bceRuler = container.querySelector(
    '.year-axis-ruler-bce',
  ) as HTMLElement;
  const ceRuler = container.querySelector('.year-axis-ruler') as HTMLElement;
  expect(parseFloat(bceRuler.style.width)).toBe(0);
  expect(parseFloat(ceRuler.style.width)).toBe(800);

  const label1500 = Array.from(
    container.querySelectorAll('.year-axis-label'),
  ).find((el) => el.textContent === '1500') as HTMLElement;
  const centuryOffsetPx = parseFloat(
    ceRuler.style.getPropertyValue('--century-tick-offset-px'),
  );
  const centurySpacingPx = parseFloat(
    ceRuler.style.getPropertyValue('--century-tick-px'),
  );
  expect(parseFloat(label1500.style.left)).toBeCloseTo(550, 5);
  expect(centuryOffsetPx).toBeCloseTo(550, 5);
  expect(centurySpacingPx).toBeCloseTo(1000, 5);
});

test('arbitrary BCE lifespan domain aligns BCE ticks to historical labels', () => {
  // Julius Caesar lifespan-fitted domain [-105, -35] over 700px (10px/yr)
  const { container } = render(
    <YearAxis
      xScale={scaleFor(-105, -35, 700)}
      visibleStartYear={-105}
      visibleEndYear={-35}
    />,
  );

  const bceRuler = container.querySelector(
    '.year-axis-ruler-bce',
  ) as HTMLElement;
  const ceRuler = container.querySelector('.year-axis-ruler') as HTMLElement;
  expect(parseFloat(bceRuler.style.width)).toBe(700);
  expect(parseFloat(ceRuler.style.width)).toBe(0);

  const label100Bce = Array.from(
    container.querySelectorAll('.year-axis-label'),
  ).find((el) => el.textContent === '100 BCE') as HTMLElement;
  const centuryOffsetPx = parseFloat(
    bceRuler.style.getPropertyValue('--century-tick-offset-px'),
  );
  // -99 (100 BCE) is 6 years right of -105 -> 60px
  expect(parseFloat(label100Bce.style.left)).toBeCloseTo(60, 5);
  expect(centuryOffsetPx).toBeCloseTo(60, 5);
});

test('the axis height fits the ruler bar plus the label row', () => {
  const { container } = render(
    <YearAxis
      xScale={scaleFor(1000, 3000, 20000)}
      visibleStartYear={1750}
      visibleEndYear={1950}
    />,
  );

  expect((container.firstElementChild as HTMLElement).style.height).toBe(
    `${AXIS_HEIGHT}px`,
  );
  expect(
    (container.querySelector('.year-axis-ruler') as HTMLElement).style.height,
  ).toBe(`${RULER_HEIGHT}px`);
});

function normalizeInlineStyleSpacing(html: string): string {
  return html.replace(
    /style="([^"]*)"/g,
    (_match, style: string) =>
      `style="${style
        .replace(/;\s+/g, ';')
        .replace(/:\s+/g, ':')
        .replace(/;$/, '')
        .replace(/:0px\b/g, ':0')}"`,
  );
}

test('renderToStaticMarkup output matches the live render for the same props', () => {
  const props = {
    xScale: scaleFor(1000, 3000, 20000),
    visibleStartYear: 1750,
    visibleEndYear: 1950,
  };
  const { container } = render(<YearAxis {...props} />);
  const staticHtml = renderToStaticMarkup(<YearAxis {...props} />);

  expect(normalizeInlineStyleSpacing(staticHtml)).toBe(
    normalizeInlineStyleSpacing(container.innerHTML),
  );
});

test('renderToStaticMarkup renders real decade-label text for a BCE/CE fixture', () => {
  const staticHtml = renderToStaticMarkup(
    <YearAxis
      xScale={scaleFor(-1000, 1000, 20000)}
      visibleStartYear={-150}
      visibleEndYear={50}
    />,
  );

  expect(staticHtml).toContain('100 BCE');
  expect(staticHtml).toContain('1 BCE');
  expect(staticHtml).toContain('>50<');
});
