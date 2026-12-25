import { useCallback, useEffect, useRef, useState } from 'react';
import type { DetailLevelId } from '../../../shared/config';
import {
  entityLinkSearch,
  readEntityLinkSlug,
  type SelectionMember,
} from '../../../shared/lib/entity';
import { trackEvent } from '../../../shared/lib/track-event';

export type {
  EntityType,
  SelectedEntityRef,
  SelectionMember,
} from '../../../shared/lib/entity';
export { ENTITY_TYPES } from '../../../shared/lib/entity';

type PendingSelection =
  | { via: 'link'; slug: string }
  | { via: 'search'; slug: string; detailLevel: DetailLevelId };

function currentLinkSlug(): string | null {
  return typeof window === 'undefined'
    ? null
    : readEntityLinkSlug(window.location.search);
}

function writeEntityLink(slug: string | null, mode: 'push' | 'replace') {
  const { pathname, search } = window.location;
  const url = pathname + entityLinkSearch(slug, search);
  if (url === pathname + search + window.location.hash) return;
  if (mode === 'push') window.history.pushState(null, '', url);
  else window.history.replaceState(window.history.state, '', url);
}

// Back closes the first opened Selection.
// The callbacks stay stable for the canvas and panel listener effects.
export function useSelection() {
  const [member, setMember] = useState<SelectionMember | null>(null);
  // Mirrors `member` for the callbacks, so they can read the latest Selection
  // without depending on it (and losing their stable identity).
  const memberRef = useRef(member);
  memberRef.current = member;
  const [pending, setPending] = useState<PendingSelection | null>(null);

  // Read after mount rather than in the useState initializer: the prerendered
  // HTML has no link, and hydration doesn't patch attribute mismatches (the
  // language switch's href), so the first client render must match it.
  useEffect(() => {
    const slug = currentLinkSlug();
    if (slug) setPending({ via: 'link', slug });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const slug = currentLinkSlug();
      if (!slug) {
        memberRef.current = null;
        setMember(null);
      }
      setPending(slug ? { via: 'link', slug } : null);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const replace = useCallback((next: SelectionMember) => {
    const previous = memberRef.current;
    memberRef.current = next;
    setMember(next);
    setPending(null);
    writeEntityLink(next.slug, previous === null ? 'push' : 'replace');
    trackEvent('entity_view', { entityType: next.ref.entityType });
  }, []);

  // Opens the entity the URL already names; it writes only to drop extra slugs
  // from the link.
  const openLink = useCallback((resolved: SelectionMember) => {
    memberRef.current = resolved;
    setMember(resolved);
    setPending(null);
    writeEntityLink(resolved.slug, 'replace');
    trackEvent('selection_open_link');
  }, []);

  // Closing (or an Entity Link that never resolves) replaces the entry
  // rather than adding one, so Back doesn't reopen what was just dismissed.
  const clear = useCallback(() => {
    memberRef.current = null;
    setMember(null);
    setPending(null);
    writeEntityLink(null, 'replace');
  }, []);

  const requestSearch = useCallback(
    (slug: string, detailLevel: DetailLevelId) => {
      setPending({ via: 'search', slug, detailLevel });
    },
    [],
  );

  const cancelPending = useCallback(() => setPending(null), []);

  return {
    member,
    pending,
    replace,
    openLink,
    clear,
    requestSearch,
    cancelPending,
  };
}
