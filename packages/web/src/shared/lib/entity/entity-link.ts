const ENTITY_PARAM = 'e';
const ENTRY_SLUG_PARAM = 's';

// The first non-empty slug; a link that repeats the param opens only that one.
export function readEntityLinkSlug(search: string): string | null {
  return new URLSearchParams(search).getAll(ENTITY_PARAM).find(Boolean) ?? null;
}

export function readEntrySlug(search: string): string | null {
  return (
    new URLSearchParams(search)
      .getAll(ENTRY_SLUG_PARAM)
      .map((s) => s.trim())
      .find(Boolean) ?? null
  );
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
