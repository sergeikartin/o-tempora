import { cleanup, render } from '@testing-library/react';
import * as d3 from 'd3';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, test } from 'vitest';
import {
  AXIS_HEIGHT,
  createLinearScale,
  MIN_DECADE_LABEL_SPACING_PX,
  PAN_MIN_YEAR,
  RULER_HEIGHT,
} from '../config';
import { overwriteGetLocale } from '../paraglide/runtime.js';
import { YearAxis } from './YearAxis';

afterEach(() => {
  cleanup();
  overwriteGetLocale(() => 'en');
});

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

test('label spacing steps adaptively (10y → 20y → 50y → 100y) as pixels-per-year shrinks', () => {
  // 20-year step: 10y spacing < 40px, 20y spacing >= 40px (e.g. 2.5px/yr -> 25px/10y, 50px/20y)
  const step20 = render(
    <YearAxis
      xScale={createLinearScale([1820, 1960], [0, 350])}
      visibleStartYear={1820}
      visibleEndYear={1960}
    />,
  );
  const labels20 = Array.from(
    step20.container.querySelectorAll('.year-axis-label'),
  ).map((el) => el.textContent);
  expect(labels20).toContain('1840');
  expect(labels20).toContain('1900');
  expect(labels20).not.toContain('1830');
  cleanup();

  // 50-year step: 20y spacing < 40px, 50y spacing >= 40px (e.g. 1.2px/yr -> 24px/20y, 60px/50y)
  const step50 = render(
    <YearAxis
      xScale={scaleFor(1000, 3000, 2000 * 1.2)}
      visibleStartYear={1750}
      visibleEndYear={1950}
    />,
  );
  const labels50 = Array.from(
    step50.container.querySelectorAll('.year-axis-label'),
  ).map((el) => el.textContent);
  expect(labels50).toContain('1800');
  expect(labels50).toContain('1850');
  expect(labels50).not.toContain('1820');
  cleanup();

  // 100-year step (century-only): 50y spacing < 40px (e.g. 0.5px/yr -> 25px/50y)
  const step100 = render(
    <YearAxis
      xScale={scaleFor(1000, 3000, 2000 * 0.5)}
      visibleStartYear={1750}
      visibleEndYear={1950}
    />,
  );
  const labels100 = Array.from(
    step100.container.querySelectorAll('.year-axis-label'),
  ).map((el) => el.textContent);
  expect(labels100).toContain('1800');
  expect(labels100).toContain('1900');
  expect(labels100).not.toContain('1850');
  expect(labels100).not.toContain('1810');
});

test('wide multi-millennium scales step ruler ticks, labels, and major pill badges beyond 100 years', () => {
  // ~3000y domain over 1100px (~0.367 px/yr, like /mahabharata/ desktop):
  // cadence = 100y minor / 250y zebra / 1000y major; labels every 200y
  const { container } = render(
    <YearAxis
      xScale={createLinearScale([-750, 2250], [0, 1100])}
      visibleStartYear={-750}
      visibleEndYear={2250}
    />,
  );

  const ceRuler = container.querySelector('.year-axis-ruler') as HTMLElement;
  const pxPerYear = 1100 / 3000;
  expect(
    parseFloat(ceRuler.style.getPropertyValue('--decade-tick-px')),
  ).toBeCloseTo(100 * pxPerYear, 3);
  expect(
    parseFloat(ceRuler.style.getPropertyValue('--century-tick-px')),
  ).toBeCloseTo(1000 * pxPerYear, 3);

  const labelEls = Array.from(container.querySelectorAll('.year-axis-label'));
  const texts = labelEls.map((el) => el.textContent);
  expect(texts).toContain('1 BCE');
  expect(texts).toContain('200');
  expect(texts).toContain('1000');
  expect(texts).toContain('2000');
  expect(texts).not.toContain('100');

  const labelFor = (text: string) =>
    labelEls.find((el) => el.textContent === text);
  expect(labelFor('1 BCE')?.classList.contains('year-axis-label-century')).toBe(
    true,
  );
  expect(labelFor('1000')?.classList.contains('year-axis-label-century')).toBe(
    true,
  );
  expect(labelFor('200')?.classList.contains('year-axis-label-century')).toBe(
    false,
  );
});

test('edgeInsets clamps edge labels inward and preserves century labels over colliding clamped neighbors', () => {
  // [1790, 1860] over 560px (8px/yr): 1790 sits at x=0 (clamped inward near 1800 century badge),
  // 1860 sits at x=560 (clamped inward cleanly clear of 1850).
  const { container } = render(
    <YearAxis
      xScale={createLinearScale([1790, 1860], [0, 560])}
      visibleStartYear={1790}
      visibleEndYear={1860}
      edgeInsets={{ left: 22, right: 4 }}
    />,
  );

  const labelEls = Array.from(
    container.querySelectorAll<HTMLElement>('.year-axis-label'),
  );
  const texts = labelEls.map((el) => el.textContent);
  expect(texts).toContain('1800');
  expect(texts).toContain('1860');
  const label1860 = labelEls.find((el) => el.textContent === '1860');
  expect(parseFloat(label1860?.style.left ?? '0')).toBeLessThan(560);
  expect(parseFloat(label1860?.style.left ?? '0')).toBeGreaterThan(500);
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

test('the axis height matches the unified engraved ruler bar', () => {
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
        .replace(/:0px\b/g, ':0')
        .replace(
          /(\d+\.\d+)px/g,
          (_m, n: string) => `${Number(Number(n).toFixed(4))}px`,
        )}"`,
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

test('edgeInsets keeps Russian panoramic BCE/CE ticks symmetric without asymmetric dropouts', () => {
  overwriteGetLocale(() => 'ru');

  // Desktop panoramic measure (~978px): all 200y Russian BCE ticks fit beside "1 до н. э."
  const desktop = render(
    <YearAxis
      xScale={createLinearScale([-800, 2025], [0, 978])}
      visibleStartYear={-800}
      visibleEndYear={2025}
      edgeInsets={{ left: 8, right: 8 }}
    />,
  );
  const desktopTexts = Array.from(
    desktop.container.querySelectorAll('.year-axis-label'),
  ).map((el) => el.textContent);
  expect(desktopTexts).toContain('600 до н. э.');
  expect(desktopTexts).toContain('400 до н. э.');
  expect(desktopTexts).toContain('200 до н. э.');
  expect(desktopTexts).toContain('1 до н. э.');
  cleanup();

  // Tablet width (~710px) where 200y Russian BCE labels would collide: steps up
  // uniformly to 500y across the entire axis instead of dropping individual BCE ticks.
  const tablet = render(
    <YearAxis
      xScale={createLinearScale([-800, 2025], [0, 710])}
      visibleStartYear={-800}
      visibleEndYear={2025}
      edgeInsets={{ left: 8, right: 8 }}
    />,
  );
  const tabletTexts = Array.from(
    tablet.container.querySelectorAll('.year-axis-label'),
  ).map((el) => el.textContent);
  expect(tabletTexts).toEqual([
    '500 до н. э.',
    '1 до н. э.',
    '500',
    '1000',
    '1500',
    '2000',
  ]);
  cleanup();

  // Phone width (~356px): preserves 500 до н. э. symmetrically alongside 1 до н. э. and CE ticks.
  const mobile = render(
    <YearAxis
      xScale={createLinearScale([-800, 2025], [0, 356])}
      visibleStartYear={-800}
      visibleEndYear={2025}
      edgeInsets={{ left: 8, right: 8 }}
    />,
  );
  const mobileTexts = Array.from(
    mobile.container.querySelectorAll('.year-axis-label'),
  ).map((el) => el.textContent);
  expect(mobileTexts).toEqual([
    '500 до н. э.',
    '1 до н. э.',
    '500',
    '1000',
    '1500',
    '2000',
  ]);
});
