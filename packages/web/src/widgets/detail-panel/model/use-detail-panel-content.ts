import type { EntityDetails } from '@o-tempora/shared-types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  defaultEntityContentStore,
  type EntityContentStore,
} from '../../../shared/api';
import type { TimelineEntity } from '../../../shared/lib/entity';
import { getLocale } from '../../../shared/paraglide/runtime.js';

export type DetailPanelContentState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'details'; details: EntityDetails | null };

type RawSettled =
  | { status: 'failed' }
  | { status: 'details'; details: EntityDetails | null };

// DetailPanel only serves unprofiled entities; profiled entities live on
// dedicated Profile Pages (`/<slug>/`, `/ru/<slug>/`).
export function useDetailPanelContent(
  selectedEntity: TimelineEntity | null,
  store: EntityContentStore = defaultEntityContentStore,
): {
  content: DetailPanelContentState | undefined;
  retry: () => void;
} {
  const locale = getLocale();
  const slug = selectedEntity?.entity.slug ?? null;
  const key = slug ? `${locale}/details/${slug}` : null;

  const cachedDetails = slug ? store.getCachedDetails(locale, slug) : undefined;
  const hasCached = cachedDetails !== undefined;

  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{
    key: string;
    attempt: number;
    state: RawSettled;
  } | null>(null);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!key || !slug || hasCached) return;
    let isCurrent = true;

    store.loadDetails(locale, slug).then(
      (details) => {
        if (isCurrent) {
          setSettled({ key, attempt, state: { status: 'details', details } });
        }
      },
      () => {
        if (isCurrent) {
          setSettled({ key, attempt, state: { status: 'failed' } });
        }
      },
    );

    return () => {
      isCurrent = false;
    };
  }, [attempt, hasCached, key, locale, slug, store]);

  const content = useMemo<DetailPanelContentState | undefined>(() => {
    if (!key || !slug || !selectedEntity) return undefined;
    if (cachedDetails !== undefined) {
      return { status: 'details', details: cachedDetails };
    }
    if (settled?.key === key && settled.attempt === attempt) {
      return settled.state;
    }
    return { status: 'loading' };
  }, [attempt, cachedDetails, key, selectedEntity, settled, slug]);

  return { content, retry };
}
