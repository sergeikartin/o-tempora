import {
  type DetailBucket,
  detailBucketForSlug,
  type EntityDetails,
  type Profile,
} from '@o-tempora/shared-types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getLocale } from '../../../shared/paraglide/runtime.js';
import {
  type DetailPanelEntity,
  LANE_FALLBACK_COLOR,
  laneColor,
} from '../lib/build-drawer-content';
import type { ProfileBody, ResolvedConnection } from '../lib/profile';

export type DetailPanelContentState =
  | { status: 'loading'; kind: 'profile' | 'details' }
  | { status: 'failed' }
  | {
      status: 'profile';
      profile: ProfileBody;
      color: string;
      connections: readonly ResolvedConnection[];
    }
  | { status: 'details'; details: EntityDetails | null };

// One request per URL per page load; failed requests are dropped so retrying or
// reopening refetches. Resolved payloads stay cached synchronously so revisiting
// a Profile or opening another entity in the same Detail bucket renders without
// a loading flash.
const requests = new Map<string, Promise<unknown>>();
const resolved = new Map<string, unknown>();

function loadCachedJson<T>(url: string): Promise<T> {
  let request = requests.get(url) as Promise<T> | undefined;
  if (!request) {
    request = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`${url}: ${response.status}`);
        return response.json() as Promise<T>;
      })
      .then((data) => {
        resolved.set(url, data);
        return data;
      });
    request.catch(() => requests.delete(url));
    requests.set(url, request);
  }
  return request;
}

export function clearDetailPanelCache(): void {
  requests.clear();
  resolved.clear();
}

function resourceFor(
  entity: DetailPanelEntity,
  locale: string,
): { kind: 'profile' | 'details'; url: string } {
  const { slug, hasProfile } = entity.entity;
  if (hasProfile) {
    return {
      kind: 'profile',
      url: `${import.meta.env.BASE_URL}profiles/${locale}/${slug}.json`,
    };
  }
  const bucket = detailBucketForSlug(slug);
  return {
    kind: 'details',
    url: `${import.meta.env.BASE_URL}details/${locale}/${bucket}.json`,
  };
}

type RawSettled =
  | { status: 'failed' }
  | { status: 'profile'; profile: Profile }
  | { status: 'details'; details: EntityDetails | null };

const EMPTY_SLUGS: readonly string[] = [];

export function useDetailPanelContent(
  selectedEntity: DetailPanelEntity | null,
  findBySlug: (slug: string) => DetailPanelEntity | null,
): {
  content: DetailPanelContentState | undefined;
  retry: () => void;
  connectionSlugs: readonly string[];
} {
  const locale = getLocale();
  const slug = selectedEntity?.entity.slug ?? null;
  const resource = selectedEntity ? resourceFor(selectedEntity, locale) : null;
  const kind = resource?.kind ?? null;
  const url = resource?.url ?? null;
  const key =
    selectedEntity && kind
      ? `${locale}/${kind}/${selectedEntity.entity.slug}`
      : null;
  const cachedPayload = url ? resolved.get(url) : undefined;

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
    if (!kind || !url || !key || !slug) return;
    if (resolved.has(url)) return;
    let isCurrent = true;

    if (kind === 'profile') {
      loadCachedJson<Profile>(url).then(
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
      loadCachedJson<DetailBucket>(url).then(
        (bucket) => {
          if (isCurrent) {
            setSettled({
              key,
              attempt,
              state: { status: 'details', details: bucket[slug] ?? null },
            });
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
  }, [attempt, key, kind, slug, url]);

  const rawState:
    | RawSettled
    | { status: 'loading'; kind: 'profile' | 'details' }
    | undefined = useMemo(() => {
    if (!kind || !key || !slug) return undefined;
    if (cachedPayload !== undefined) {
      if (kind === 'profile') {
        return { status: 'profile', profile: cachedPayload as Profile };
      }
      const bucket = cachedPayload as DetailBucket;
      return { status: 'details', details: bucket[slug] ?? null };
    }
    if (settled?.key === key && settled.attempt === attempt) {
      return settled.state;
    }
    return { status: 'loading', kind };
  }, [attempt, cachedPayload, key, kind, settled, slug]);

  const content = useMemo<DetailPanelContentState | undefined>(() => {
    if (!rawState || !selectedEntity) return undefined;
    if (rawState.status !== 'profile') return rawState;
    const { connections: shipped, ...profile } = rawState.profile;
    const connections: ResolvedConnection[] = shipped.map((connection) => {
      const target = findBySlug(connection.slug);
      return {
        slug: connection.slug,
        name: connection.name,
        reason: connection.reason,
        color: target
          ? laneColor(target)
          : LANE_FALLBACK_COLOR[connection.lane],
      };
    });
    return {
      status: 'profile',
      profile,
      color: laneColor(selectedEntity),
      connections,
    };
  }, [rawState, selectedEntity, findBySlug]);

  const connectionSlugs = useMemo<readonly string[]>(() => {
    if (rawState?.status !== 'profile') return EMPTY_SLUGS;
    return rawState.profile.connections.map((c) => c.slug);
  }, [rawState]);

  return { content, retry, connectionSlugs };
}
