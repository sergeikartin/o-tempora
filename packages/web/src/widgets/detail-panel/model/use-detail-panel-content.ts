import type { EntityDetails, Profile } from '@o-tempora/shared-types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  defaultEntityContentStore,
  type EntityContentStore,
} from '../../../shared/api';
import type { TimelineEntity } from '../../../shared/lib/entity';
import { getLocale } from '../../../shared/paraglide/runtime.js';

// Summary fields the compact DetailPanel shows when a profiled entity is
// opened directly on `/timeline/?e=<slug>` (full Profile lives at `/<slug>/`).
export type ProfileSummary = Pick<
  Profile,
  'overview' | 'wikipediaUrl' | 'image' | 'imageAttribution'
>;

export type DetailPanelContentState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'profile'; profile: ProfileSummary }
  | { status: 'details'; details: EntityDetails | null };

type RawSettled =
  | { status: 'failed' }
  | { status: 'profile'; profile: Profile }
  | { status: 'details'; details: EntityDetails | null };

const EMPTY_SLUGS: readonly string[] = [];

export function useDetailPanelContent(
  selectedEntity: TimelineEntity | null,
  store: EntityContentStore = defaultEntityContentStore,
): {
  content: DetailPanelContentState | undefined;
  retry: () => void;
  connectionSlugs: readonly string[];
} {
  const locale = getLocale();
  const slug = selectedEntity?.entity.slug ?? null;
  const kind = selectedEntity
    ? selectedEntity.entity.hasProfile
      ? 'profile'
      : 'details'
    : null;
  const key = kind && slug ? `${locale}/${kind}/${slug}` : null;

  const cachedProfile =
    kind === 'profile' && slug
      ? store.getCachedProfile(locale, slug)
      : undefined;
  const cachedDetails =
    kind === 'details' && slug
      ? store.getCachedDetails(locale, slug)
      : undefined;
  const hasCached =
    kind === 'profile'
      ? cachedProfile !== undefined
      : kind === 'details'
        ? cachedDetails !== undefined
        : false;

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
    if (!kind || !key || !slug || hasCached) return;
    let isCurrent = true;

    if (kind === 'profile') {
      store.loadProfile(locale, slug).then(
        (profile) => {
          if (isCurrent) {
            setSettled({ key, attempt, state: { status: 'profile', profile } });
          }
        },
        () => {
          if (isCurrent) {
            setSettled({ key, attempt, state: { status: 'failed' } });
          }
        },
      );
    } else {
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
    }

    return () => {
      isCurrent = false;
    };
  }, [attempt, hasCached, key, kind, locale, slug, store]);

  const rawState: RawSettled | { status: 'loading' } | undefined =
    useMemo(() => {
      if (!kind || !key || !slug) return undefined;
      if (kind === 'profile' && cachedProfile !== undefined) {
        return { status: 'profile', profile: cachedProfile };
      }
      if (kind === 'details' && cachedDetails !== undefined) {
        return { status: 'details', details: cachedDetails };
      }
      if (settled?.key === key && settled.attempt === attempt) {
        return settled.state;
      }
      return { status: 'loading' };
    }, [attempt, cachedDetails, cachedProfile, key, kind, settled, slug]);

  const content = useMemo<DetailPanelContentState | undefined>(() => {
    if (!rawState || !selectedEntity) return undefined;
    if (rawState.status !== 'profile') return rawState;
    const { overview, wikipediaUrl, image, imageAttribution } =
      rawState.profile;
    return {
      status: 'profile',
      profile: {
        overview,
        wikipediaUrl,
        ...(image ? { image } : {}),
        ...(imageAttribution ? { imageAttribution } : {}),
      },
    };
  }, [rawState, selectedEntity]);

  const connectionSlugs = useMemo<readonly string[]>(() => {
    if (rawState?.status !== 'profile') return EMPTY_SLUGS;
    return rawState.profile.connections.map((c) => c.slug);
  }, [rawState]);

  return { content, retry, connectionSlugs };
}
