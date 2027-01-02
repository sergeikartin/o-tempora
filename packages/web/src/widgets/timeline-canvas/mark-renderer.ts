import { interpolateNumber } from 'd3-interpolate';
import { type Selection, select } from 'd3-selection';
import 'd3-transition';
import {
  APPROX_BAR_DOTS,
  APPROX_POINT_DOTS,
  HIT_AREA_PADDING_PX,
  LABEL_TEXT_HEIGHT_PX,
  PERIOD_LINE_HEIGHT,
  SELECTED_LINE_HEIGHT_PX,
  SELECTED_POINT_RADIUS_PX,
  SELECTION_HALO_PX,
} from '../../shared/config';
import {
  motionDurationMs,
  prefersReducedMotion,
} from '../../shared/lib/motion';
import {
  APPROX_BAR_TAIL_PX,
  APPROX_POINT_LABEL_OFFSET_PX,
  POINT_LABEL_OFFSET_PX,
  POINT_RADIUS,
} from '../../shared/types';
import type { PersonLayout, PointLayout, RangeLayout } from './map-to-items';
import { pointHitHeight, pointHitY, pointLabelY } from './options';

type Attrs = Record<string, string | number>;
type StyleMap = Record<string, string | undefined>;

/**
 * One of a mark's 4 fixed DOM children — built once per entering datum, in
 * declaration order, from a `<rect>`/`<line>`/`<circle>`/`<text>`.
 */
interface MarkShapePart {
  tag: 'rect' | 'line' | 'circle' | 'text';
  /** Literal (non-CSS-Module) marker class the D3 join's enter/update/exit selectors key off. */
  markerClass: string;
  /** Key into the lane's own CSS-Module `styles` object — resolved by the caller, since each lane has its own module. */
  styleKey: string;
  /** Attrs fixed at creation time — never touched again by the update selection. */
  attrs?: Attrs;
}

interface MarkParts {
  readonly hit: MarkShapePart;
  readonly halo: MarkShapePart;
  readonly mark: MarkShapePart;
  readonly label: MarkShapePart;
}

type LabelContent =
  | { readonly kind: 'text'; readonly text: string }
  | {
      readonly kind: 'tspans';
      readonly lines: readonly string[];
      readonly x: number;
    };

interface ApproxDot {
  readonly cx: number;
  readonly r: number;
  readonly opacity: number;
}

interface ApproxTailSpec {
  readonly anchorX: number;
  readonly anchorY: number;
  readonly fill: string;
  readonly dots: readonly ApproxDot[];
}

function buildBarApproxTails(
  d: {
    x1: number;
    x2: number;
    fill: string;
    startApproximate?: true;
    endApproximate?: true;
  },
  y: number,
): ApproxTailSpec[] {
  const capR = PERIOD_LINE_HEIGHT / 2;
  const tails: ApproxTailSpec[] = [];
  if (d.startApproximate) {
    tails.push({
      anchorX: d.x1,
      anchorY: y,
      fill: d.fill,
      dots: APPROX_BAR_DOTS.map((dot) => ({
        cx: -(capR + dot.dx),
        r: dot.r,
        opacity: dot.opacity,
      })),
    });
  }
  if (d.endApproximate) {
    tails.push({
      anchorX: d.x2,
      anchorY: y,
      fill: d.fill,
      dots: APPROX_BAR_DOTS.map((dot) => ({
        cx: capR + dot.dx,
        r: dot.r,
        opacity: dot.opacity,
      })),
    });
  }
  return tails;
}

function buildPointApproxTails(d: PointLayout): ApproxTailSpec[] {
  if (!d.approximate) return [];
  return [
    {
      anchorX: d.x,
      anchorY: d.markerY,
      fill: d.fill,
      dots: [
        ...APPROX_POINT_DOTS.map((dot) => ({
          cx: -dot.dx,
          r: dot.r,
          opacity: dot.opacity,
        })),
        ...APPROX_POINT_DOTS.map((dot) => ({
          cx: dot.dx,
          r: dot.r,
          opacity: dot.opacity,
        })),
      ],
    },
  ];
}

const APPROX_DOTS_MARKER_CLASS = 'd3-approx-dots';
const APPROX_SCALE_CLASS = 'd3-approx-scale';

/**
 * Complete rendering specification for one Mark shape (person line, range line,
 * or point dot). Shared by prerender HTML generation, live D3 joins, and
 * selection highlight syncing so geometry, DOM structure, and marker classes
 * live in one place.
 */
export interface MarkDescriptor<Datum extends { id: string }> {
  readonly groupSelector: string;
  readonly nodeClass: string;
  readonly parts: MarkParts;
  readonly centerYAttr: 'y1' | 'cy';
  readonly centerY: (d: Datum) => number;
  readonly haloGeometryAttrs: readonly string[];
  readonly groupAttrs?: (d: Datum) => Attrs;
  readonly hitAttrs: (d: Datum) => Attrs;
  readonly haloAttrs: (d: Datum) => Attrs;
  readonly markAttrs: (d: Datum) => Attrs;
  readonly approxTails: (d: Datum) => readonly ApproxTailSpec[];
  readonly labelAttrs: (d: Datum) => Attrs;
  readonly labelContent: (d: Datum) => LabelContent;
}

/** Structural subset of MarkDescriptor needed by datum-independent operations (highlights). */
export type AnyMarkDescriptor = Pick<
  MarkDescriptor<{ id: string }>,
  'parts' | 'haloGeometryAttrs'
>;

const MARK_ID_SELECTOR = '.d3-hit';

const HALO_LINE_ATTRS: Attrs = {
  'stroke-width': SELECTED_LINE_HEIGHT_PX + 2 * SELECTION_HALO_PX,
  'stroke-linecap': 'round',
};

const LINE_ATTRS: Attrs = {
  'stroke-width': PERIOD_LINE_HEIGHT,
  'stroke-linecap': 'round',
};

const HIT_PART: MarkShapePart = {
  tag: 'rect',
  markerClass: 'd3-hit',
  styleKey: 'hitArea',
};

const LINE_HALO_PART: MarkShapePart = {
  tag: 'line',
  markerClass: 'd3-line-halo',
  styleKey: 'lineHalo',
  attrs: HALO_LINE_ATTRS,
};

const LINE_MARK_PART: MarkShapePart = {
  tag: 'line',
  markerClass: 'd3-line',
  styleKey: 'line',
  attrs: LINE_ATTRS,
};

export const PERSON_MARK: MarkDescriptor<PersonLayout> = {
  groupSelector: 'g.people',
  nodeClass: 'd3-person',
  parts: {
    hit: HIT_PART,
    halo: LINE_HALO_PART,
    mark: LINE_MARK_PART,
    label: {
      tag: 'text',
      markerClass: 'd3-name',
      styleKey: 'name',
      attrs: { 'dominant-baseline': 'hanging' },
    },
  },
  centerYAttr: 'y1',
  centerY: (d) => d.lineY,
  haloGeometryAttrs: ['x1', 'x2', 'y1', 'y2'],
  groupAttrs: (d) => ({
    role: 'link',
    tabindex: 0,
    'aria-label': d.ariaLabel ?? d.name,
    'data-entity-id': d.id,
    'data-entity-type': 'person',
  }),
  hitAttrs: (d) => {
    const startX = d.x1 - (d.startApproximate ? APPROX_BAR_TAIL_PX : 0);
    return {
      x: startX - HIT_AREA_PADDING_PX,
      width: d.hitX2 - startX + HIT_AREA_PADDING_PX * 2,
      y: d.labelY - HIT_AREA_PADDING_PX,
      height:
        d.lineY + PERIOD_LINE_HEIGHT / 2 - d.labelY + HIT_AREA_PADDING_PX * 2,
      'data-entity-id': d.id,
      'data-entity-type': 'person',
    };
  },
  haloAttrs: (d) => ({
    x1: d.x1,
    x2: d.x2,
    y1: d.lineY,
    y2: d.lineY,
    'data-entity-id': d.id,
  }),
  markAttrs: (d) => ({
    x1: d.x1,
    x2: d.x2,
    y1: d.lineY,
    y2: d.lineY,
    stroke: d.fill,
    'data-entity-id': d.id,
    'data-entity-type': 'person',
  }),
  approxTails: (d) => buildBarApproxTails(d, d.lineY),
  labelAttrs: (d) => ({
    x: d.x1,
    y: d.labelY,
    'data-entity-id': d.id,
    'data-entity-type': 'person',
  }),
  labelContent: (d) => ({ kind: 'text', text: d.name }),
};

export const RANGE_MARK: MarkDescriptor<RangeLayout> = {
  groupSelector: 'g.ranges',
  nodeClass: 'd3-range',
  parts: {
    hit: HIT_PART,
    halo: LINE_HALO_PART,
    mark: LINE_MARK_PART,
    label: {
      tag: 'text',
      markerClass: 'd3-range-name',
      styleKey: 'label',
      attrs: { 'text-anchor': 'start', 'dominant-baseline': 'hanging' },
    },
  },
  centerYAttr: 'y1',
  centerY: (d) => d.markerY,
  haloGeometryAttrs: ['x1', 'x2', 'y1', 'y2'],
  groupAttrs: (d) => ({
    'data-row': d.row,
    role: 'link',
    tabindex: 0,
    'aria-label': d.ariaLabel ?? d.name,
    'data-entity-id': d.id,
    'data-entity-type': 'event',
  }),
  hitAttrs: (d) => ({
    x: d.hitX1 - HIT_AREA_PADDING_PX,
    width: d.hitX2 - d.hitX1 + HIT_AREA_PADDING_PX * 2,
    y: d.markerY - PERIOD_LINE_HEIGHT / 2 - HIT_AREA_PADDING_PX,
    height:
      d.labelY +
      d.lines.length * LABEL_TEXT_HEIGHT_PX -
      (d.markerY - PERIOD_LINE_HEIGHT / 2) +
      HIT_AREA_PADDING_PX * 2,
    'data-entity-id': d.id,
    'data-entity-type': 'event',
  }),
  haloAttrs: (d) => ({
    x1: d.x1,
    x2: d.x2,
    y1: d.markerY,
    y2: d.markerY,
    'data-entity-id': d.id,
  }),
  markAttrs: (d) => ({
    x1: d.x1,
    x2: d.x2,
    y1: d.markerY,
    y2: d.markerY,
    stroke: d.fill,
    'data-entity-id': d.id,
    'data-entity-type': 'event',
  }),
  approxTails: (d) => buildBarApproxTails(d, d.markerY),
  labelAttrs: (d) => ({
    x: d.x1,
    y: d.labelY,
    'data-entity-id': d.id,
    'data-entity-type': 'event',
  }),
  labelContent: (d) => ({ kind: 'tspans', lines: d.lines, x: d.x1 }),
};

export const POINT_MARK: MarkDescriptor<PointLayout> = {
  groupSelector: 'g.points',
  nodeClass: 'd3-point-group',
  parts: {
    hit: HIT_PART,
    halo: {
      tag: 'circle',
      markerClass: 'd3-dot-halo',
      styleKey: 'dotHalo',
      attrs: { r: SELECTED_POINT_RADIUS_PX + SELECTION_HALO_PX },
    },
    mark: {
      tag: 'circle',
      markerClass: 'd3-dot',
      styleKey: 'dot',
      attrs: { r: POINT_RADIUS },
    },
    label: {
      tag: 'text',
      markerClass: 'd3-point-name',
      styleKey: 'label',
      attrs: { 'text-anchor': 'start', 'dominant-baseline': 'central' },
    },
  },
  centerYAttr: 'cy',
  centerY: (d) => d.markerY,
  haloGeometryAttrs: ['cx', 'cy'],
  groupAttrs: (d) => ({
    'data-row': d.row,
    role: 'link',
    tabindex: 0,
    'aria-label': d.ariaLabel ?? d.lines.join(' '),
    'data-entity-id': d.id,
    'data-entity-type': 'event',
  }),
  hitAttrs: (d) => ({
    x: d.hitX1 - HIT_AREA_PADDING_PX,
    width: d.hitX2 - d.hitX1 + HIT_AREA_PADDING_PX * 2,
    y: pointHitY(d.markerY, d.lines.length),
    height: pointHitHeight(d.lines.length),
    'data-entity-id': d.id,
    'data-entity-type': 'event',
  }),
  haloAttrs: (d) => ({
    cx: d.x,
    cy: d.markerY,
    'data-entity-id': d.id,
  }),
  markAttrs: (d) => ({
    cx: d.x,
    cy: d.markerY,
    fill: d.fill,
    'data-entity-id': d.id,
    'data-entity-type': 'event',
  }),
  approxTails: buildPointApproxTails,
  labelAttrs: (d) => ({
    x:
      d.x +
      (d.approximate ? APPROX_POINT_LABEL_OFFSET_PX : POINT_LABEL_OFFSET_PX),
    y: pointLabelY(d.markerY, d.lines.length),
    'data-entity-id': d.id,
    'data-entity-type': 'event',
  }),
  labelContent: (d) => ({
    kind: 'tspans',
    lines: d.lines,
    x:
      d.x +
      (d.approximate ? APPROX_POINT_LABEL_OFFSET_PX : POINT_LABEL_OFFSET_PX),
  }),
};

interface TspanSpec {
  readonly dy: number;
  readonly text: string;
}

// A trailing space on every non-final tspan keeps rendered textContent equal to
// the source name across both prerender HTML and live D3 joins.
function buildTspanSpecs(lines: readonly string[]): TspanSpec[] {
  return lines.map((line, i) => ({
    dy: i === 0 ? 0 : LABEL_TEXT_HEIGHT_PX,
    text: i < lines.length - 1 ? `${line} ` : line,
  }));
}

function partClassAttr(part: MarkShapePart, styles: StyleMap): string {
  const styleClass = styles[part.styleKey];
  return styleClass ? `${part.markerClass} ${styleClass}` : part.markerClass;
}

// Mirrors browser attribute serialization. The data is pipeline-generated, but
// escaping is cheap insurance against '&', '<' or '"' in a name.
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function attrsToHtml(attrs: Attrs): string {
  return Object.entries(attrs)
    .map(([name, value]) => ` ${name}="${escapeHtml(String(value))}"`)
    .join('');
}

function renderPartHtml(
  part: MarkShapePart,
  styles: StyleMap,
  dynamicAttrs: Attrs,
  innerHtml = '',
): string {
  const classAttr = partClassAttr(part, styles);
  return `<${part.tag} class="${classAttr}"${part.attrs ? attrsToHtml(part.attrs) : ''}${attrsToHtml(dynamicAttrs)}>${innerHtml}</${part.tag}>`;
}

function renderLabelInnerHtml(content: LabelContent): string {
  if (content.kind === 'text') return escapeHtml(content.text);
  return buildTspanSpecs(content.lines)
    .map(
      (spec) =>
        `<tspan x="${content.x}" dy="${spec.dy}">${escapeHtml(spec.text)}</tspan>`,
    )
    .join('');
}

function approxDotsClassAttr(styles: StyleMap): string {
  const styleClass = styles.approxDots;
  return styleClass
    ? `${APPROX_DOTS_MARKER_CLASS} ${styleClass}`
    : APPROX_DOTS_MARKER_CLASS;
}

function renderApproxTailsHtml(
  id: string,
  tails: readonly ApproxTailSpec[],
  styles: StyleMap,
): string {
  if (tails.length === 0) return '';
  const inner = tails
    .map((tail) => {
      const circles = tail.dots
        .map(
          (dot) =>
            `<circle cx="${dot.cx}" cy="0" r="${dot.r}" fill="${escapeHtml(tail.fill)}" opacity="${dot.opacity}"></circle>`,
        )
        .join('');
      return `<g class="d3-approx-tail" transform="translate(${tail.anchorX}, ${tail.anchorY})"><g class="${APPROX_SCALE_CLASS}">${circles}</g></g>`;
    })
    .join('');
  return `<g class="${approxDotsClassAttr(styles)}" data-entity-id="${escapeHtml(id)}">${inner}</g>`;
}

/**
 * Renders the initial prerender/hydration SVG markup for a list of marks from
 * `descriptor`. Omits invisible halo children on first paint to avoid their
 * layout and style cost; `syncSelectionHighlight` creates them lazily on
 * selection.
 */
export function renderMarksHtml<Datum extends { id: string }>(
  descriptor: MarkDescriptor<Datum>,
  layout: readonly Datum[],
  styles: StyleMap,
): string {
  const { hit, mark, label } = descriptor.parts;
  return layout
    .map((item) => {
      const groupAttrs = descriptor.groupAttrs
        ? attrsToHtml(descriptor.groupAttrs(item))
        : '';
      const children =
        renderPartHtml(hit, styles, descriptor.hitAttrs(item)) +
        renderPartHtml(mark, styles, descriptor.markAttrs(item)) +
        renderApproxTailsHtml(item.id, descriptor.approxTails(item), styles) +
        renderPartHtml(
          label,
          styles,
          descriptor.labelAttrs(item),
          renderLabelInnerHtml(descriptor.labelContent(item)),
        );
      return `<g class="${descriptor.nodeClass}"${groupAttrs}>${children}</g>`;
    })
    .join('');
}

function setAttributes(el: Element, attrs: Attrs): void {
  for (const [name, value] of Object.entries(attrs)) {
    el.setAttribute(name, String(value));
  }
}

function appendPart<Datum>(
  g: Selection<SVGGElement, Datum, SVGGElement, unknown>,
  part: MarkShapePart,
  styles: StyleMap,
): Selection<Element, Datum, SVGGElement, unknown> {
  const el = g.append(part.tag).attr('class', partClassAttr(part, styles));
  if (part.attrs) {
    for (const [name, value] of Object.entries(part.attrs)) {
      el.attr(name, value);
    }
  }
  return el as unknown as Selection<Element, Datum, SVGGElement, unknown>;
}

// Seeds `__data__` on unbound prerendered/hydrating mark nodes from their
// `.d3-hit[data-entity-id]` child so the keyed join adopts them as `update`
// instead of tearing them down and fading in a fresh `enter`.
function seedPrerenderedData<Datum extends { id: string }>(
  selection: Selection<SVGGElement, Datum | undefined, SVGGElement, unknown>,
  layout: readonly Datum[],
): void {
  const layoutById = new Map(layout.map((item) => [item.id, item]));
  selection.property('__data__', function seedOne(existing) {
    if (existing !== undefined) return existing;
    const id =
      this.querySelector(MARK_ID_SELECTOR)?.getAttribute('data-entity-id');
    return id ? layoutById.get(id) : undefined;
  });
}

function applyPartAttrs<Datum>(
  groups: Selection<SVGGElement, Datum, SVGGElement, unknown>,
  markerClass: string,
  getAttrs: (d: Datum) => Attrs,
): void {
  groups.select<SVGElement>(`.${markerClass}`).each(function (d) {
    if (this) setAttributes(this, getAttrs(d));
  });
}

/**
 * Synchronizes one mark kind's D3 enter/update/exit join inside `svgEl`,
 * adopting prerendered nodes, cancelling in-flight exits on re-enter, updating
 * all part attributes from `descriptor`, and animating row shifts with a single
 * group-level `translate(0, dy)` transform.
 */
export function syncMarkJoin<Datum extends { id: string }>(
  svgEl: SVGSVGElement,
  descriptor: MarkDescriptor<Datum>,
  layout: readonly Datum[],
  styles: StyleMap,
): void {
  const svg = select(svgEl);
  const reducedMotion = prefersReducedMotion();
  const durationMs = motionDurationMs('--motion-duration-base');
  const { hit, halo, mark, label } = descriptor.parts;

  const nodes = svg
    .select<SVGGElement>(descriptor.groupSelector)
    .selectAll<SVGGElement, Datum | undefined>(`g.${descriptor.nodeClass}`);
  seedPrerenderedData(nodes, layout);

  const groups = nodes
    .data(layout, (d) => d?.id ?? '')
    .join(
      (enter) => {
        const g = enter.append('g').attr('class', descriptor.nodeClass);
        // A new mark starts at its target row: only an existing mark's row
        // change animates (the row-shift transform below); seeding centerYAttr
        // here ensures previousCenterYById matches the target so dy === 0.
        appendPart(g, hit, styles);
        appendPart(g, halo, styles);
        const markEl = appendPart(g, mark, styles);
        appendPart(g, label, styles);
        markEl.attr(descriptor.centerYAttr, descriptor.centerY);
        if (!reducedMotion) {
          g.style('opacity', 0)
            .transition()
            .duration(durationMs)
            .style('opacity', 1);
        }
        return g;
      },
      // A datum that re-enters before its exit transition finished (e.g. a
      // filter toggled back within motionDurationMs) rejoins as `update` with
      // its DOM node mid-fade and a pending unnamed opacity-to-0-then-remove
      // transition. interrupt() cancels it so it can't remove a kept mark.
      (update) =>
        update.interrupt().style('opacity', 1).style('pointer-events', null),
      (exit) => {
        // pointer-events: none and no tabindex first, so a fading-out mark can't be hovered, clicked, or focused.
        const cleaned = exit
          .attr('tabindex', null)
          .style('pointer-events', 'none');
        if (reducedMotion) return cleaned.remove();
        return cleaned
          .transition()
          .duration(durationMs)
          .style('opacity', 0)
          .remove();
      },
    );

  // Capture each mark's last committed center-y before overwriting attrs below.
  // Nothing here is attribute-transitioned, so the mark element always carries
  // its last committed coordinate, never a mid-tween value.
  const previousCenterYById = new Map<string, number>();
  const markSelector = `.${mark.markerClass}`;
  groups.each(function (d) {
    const el = this.querySelector<SVGElement>(markSelector);
    const prior = el?.getAttribute(descriptor.centerYAttr);
    if (prior !== null && prior !== undefined) {
      previousCenterYById.set(d.id, Number(prior));
    }
  });

  if (descriptor.groupAttrs) {
    const getGroupAttrs = descriptor.groupAttrs;
    groups.each(function (d) {
      setAttributes(this, getGroupAttrs(d));
    });
  }

  applyPartAttrs(groups, hit.markerClass, descriptor.hitAttrs);
  applyPartAttrs(groups, halo.markerClass, descriptor.haloAttrs);
  applyPartAttrs(groups, mark.markerClass, descriptor.markAttrs);

  const labelSelector = `.${label.markerClass}`;
  groups.each(function (d) {
    const tails = descriptor.approxTails(d);
    const existing = this.querySelector<SVGGElement>(
      `.${APPROX_DOTS_MARKER_CLASS}`,
    );
    if (tails.length === 0) {
      existing?.remove();
      return;
    }
    const container =
      existing ??
      (() => {
        const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        el.setAttribute('class', approxDotsClassAttr(styles));
        const before = this.querySelector(labelSelector);
        this.insertBefore(el, before);
        return el;
      })();
    container.setAttribute('data-entity-id', d.id);
    select(container)
      .selectAll<SVGGElement, ApproxTailSpec>('g.d3-approx-tail')
      .data(tails)
      .join((enter) => {
        const tailG = enter.append('g').attr('class', 'd3-approx-tail');
        tailG.append('g').attr('class', APPROX_SCALE_CLASS);
        return tailG;
      })
      .attr('transform', (t) => `translate(${t.anchorX}, ${t.anchorY})`)
      .select<SVGGElement>(`g.${APPROX_SCALE_CLASS}`)
      .each(function (t) {
        select(this)
          .selectAll<SVGCircleElement, ApproxDot>('circle')
          .data(t.dots)
          .join('circle')
          .attr('cx', (dot) => dot.cx)
          .attr('cy', 0)
          .attr('r', (dot) => dot.r)
          .attr('fill', t.fill)
          .attr('opacity', (dot) => dot.opacity);
      });
  });

  groups.select<SVGTextElement>(`.${label.markerClass}`).each(function (d) {
    setAttributes(this, descriptor.labelAttrs(d));
    const content = descriptor.labelContent(d);
    if (content.kind === 'text') {
      select(this).text(content.text);
      return;
    }
    const specs = buildTspanSpecs(content.lines);
    select(this)
      .selectAll<SVGTSpanElement, TspanSpec>('tspan')
      .data(specs)
      .join('tspan')
      .attr('x', content.x)
      .attr('dy', (s) => s.dy)
      .text((s) => s.text);
  });

  // Ease each row-shifted <g> from a translate holding it at its old row back
  // to identity — one compositor-friendly transform instead of per-child timers.
  groups.each(function (d) {
    const targetCenterY = descriptor.centerY(d);
    const priorCenterY = previousCenterYById.get(d.id) ?? targetCenterY;
    const dy = priorCenterY - targetCenterY;
    const group = select(this);
    // Named so this only interrupts a prior row-shift transition, never the
    // enter branch's unnamed fade-in transition.
    group.interrupt('row-shift');
    if (dy === 0 || reducedMotion) {
      group.attr('transform', null);
      return;
    }
    // Set synchronously first (a transition's first tick lands a frame later),
    // then ease with attrTween on a plain number (jsdom lacks SVGTransformList).
    group.attr('transform', `translate(0, ${dy})`);
    group
      .transition('row-shift')
      .duration(durationMs)
      .attrTween('transform', () => {
        const interpolate = interpolateNumber(dy, 0);
        return (t) => `translate(0, ${interpolate(t)})`;
      });
  });
}

function ensureHaloChild(
  svg: SVGSVGElement,
  descriptor: AnyMarkDescriptor,
  styles: StyleMap,
  id: string,
): void {
  const { halo, mark } = descriptor.parts;
  const real = svg.querySelector<SVGGraphicsElement>(
    `.${mark.markerClass}[data-entity-id="${id}"]`,
  );
  const group = real?.parentElement;
  if (!real || !group) return;
  if (group.querySelector(`.${halo.markerClass}`)) return;

  const el = document.createElementNS('http://www.w3.org/2000/svg', halo.tag);
  el.setAttribute('class', partClassAttr(halo, styles));
  if (halo.attrs) setAttributes(el, halo.attrs);
  for (const attr of descriptor.haloGeometryAttrs) {
    const value = real.getAttribute(attr);
    if (value !== null) el.setAttribute(attr, value);
  }
  el.setAttribute('data-entity-id', id);

  // Paint order: the halo sits immediately behind the real mark.
  group.insertBefore(el, real);
}

/**
 * Ensures halo children exist for `selectedIds` (created lazily for prerendered
 * marks that omitted them on first paint) and toggles selection highlight
 * classes across all mark kinds owned by a lane.
 */
export function syncSelectionHighlight(
  svg: SVGSVGElement,
  descriptors: readonly AnyMarkDescriptor[],
  styles: StyleMap,
  selectedIds: readonly string[],
): void {
  for (const id of selectedIds) {
    for (const descriptor of descriptors) {
      ensureHaloChild(svg, descriptor, styles, id);
    }
  }

  const markSelector = [
    ...descriptors.flatMap(({ parts }) => [
      `.${parts.halo.markerClass}[data-entity-id]`,
      `.${parts.mark.markerClass}[data-entity-id]`,
    ]),
    `.${APPROX_DOTS_MARKER_CLASS}[data-entity-id]`,
  ].join(', ');
  const labelSelector = descriptors
    .map(({ parts }) => `.${parts.label.markerClass}[data-entity-id]`)
    .join(', ');

  const highlightClass = styles.searchHighlight;
  const labelHighlightClass = styles.searchHighlightLabel;

  if (highlightClass) {
    for (const el of svg.querySelectorAll(markSelector)) {
      el.classList.toggle(
        highlightClass,
        selectedIds.includes(el.getAttribute('data-entity-id') ?? ''),
      );
    }
  }
  if (labelHighlightClass) {
    for (const el of svg.querySelectorAll(labelSelector)) {
      el.classList.toggle(
        labelHighlightClass,
        selectedIds.includes(el.getAttribute('data-entity-id') ?? ''),
      );
    }
  }
}
