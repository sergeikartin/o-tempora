const ENTITY_PARAM = 'e';
const ERA_FROM_PARAM = 'from';
const ERA_TO_PARAM = 'to';

// The first non-empty slug; a link that repeats the param opens only that one.
export function readEntityLinkSlug(search: string): string | null {
  return new URLSearchParams(search).getAll(ENTITY_PARAM).find(Boolean) ?? null;
}

// `search` with the entity param replaced by `slug` (null removes it), every
// other param left untouched.
export function entityLinkSearch(slug: string | null, search = ''): string {
  const params = new URLSearchParams(search);
  params.delete(ENTITY_PARAM);
  if (slug) params.append(ENTITY_PARAM, slug);
  const next = params.toString();
  return next ? `?${next}` : '';
}

export interface EraRange {
  from: number;
  to: number;
}

function parseAstronomicalInteger(raw: string | null): number | null {
  if (!raw || !/^-?\d+$/.test(raw)) return null;
  const year = Number(raw);
  return Number.isSafeInteger(year) ? year : null;
}

// Astronomical integer year range (`?from=1797&to=1851` or `?from=-100&to=-44`)
// used to land on the timeline framed on an era without opening a Selection.
export function readEraRange(search: string): EraRange | null {
  const params = new URLSearchParams(search);
  const a = parseAstronomicalInteger(params.get(ERA_FROM_PARAM));
  const b = parseAstronomicalInteger(params.get(ERA_TO_PARAM));
  if (a === null || b === null) return null;
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}

// `search` with `from`/`to` replaced by `range` (null removes both), every
// other param left untouched.
export function eraRangeSearch(range: EraRange | null, search = ''): string {
  const params = new URLSearchParams(search);
  params.delete(ERA_FROM_PARAM);
  params.delete(ERA_TO_PARAM);
  if (range !== null) {
    const start = Math.round(Math.min(range.from, range.to));
    const end = Math.round(Math.max(range.from, range.to));
    params.set(ERA_FROM_PARAM, String(start));
    params.set(ERA_TO_PARAM, String(end));
  }
  const next = params.toString();
  return next ? `?${next}` : '';
}

// A Profile Anchor: the URL fragment `#moment-<n>` or `#fact-<n>` that names
// one Key Moment or Interesting Fact of the opened Profile, counted from 1. Only the
// Landing Page writes it; the Entity Link itself stays one slug.
export type ProfileAnchorKind = 'moment' | 'fact';

export interface ProfileAnchor {
  kind: ProfileAnchorKind;
  index: number;
}

export function entityLinkHash(anchor: ProfileAnchor | undefined): string {
  return anchor ? `#${anchor.kind}-${anchor.index}` : '';
}

export function readEntityLinkAnchor(hash: string): ProfileAnchor | null {
  const match = /^#(moment|fact)-([1-9]\d*)$/.exec(hash);
  if (!match) return null;
  return { kind: match[1] as ProfileAnchorKind, index: Number(match[2]) };
}
