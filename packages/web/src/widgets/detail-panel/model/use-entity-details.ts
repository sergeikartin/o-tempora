import {
  type DetailBucket,
  detailBucketForSlug,
  type EntityDetails,
} from '@o-tempora/shared-types';
import { useCallback, useEffect, useState } from 'react';
import { getLocale } from '../../../shared/paraglide/runtime.js';

export type EntityDetailsState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; details: EntityDetails | null };

// One request per Detail bucket per page load; failed requests are dropped so
// retrying or reopening refetches. Resolved buckets stay cached synchronously
// so other entities in the same bucket open without a loading flash.
const requests = new Map<string, Promise<DetailBucket>>();
const resolvedBuckets = new Map<string, DetailBucket>();

function bucketUrl(locale: string, bucket: string): string {
  return `${import.meta.env.BASE_URL}details/${locale}/${bucket}.json`;
}

export function loadDetailBucket(
  bucket: string,
  locale: string = getLocale(),
): Promise<DetailBucket> {
  const url = bucketUrl(locale, bucket);
  let request = requests.get(url);
  if (!request) {
    request = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`${url}: ${response.status}`);
        return response.json() as Promise<DetailBucket>;
      })
      .then((data) => {
        resolvedBuckets.set(url, data);
        return data;
      });
    request.catch(() => requests.delete(url));
    requests.set(url, request);
  }
  return request;
}

export function clearEntityDetailsCache(): void {
  requests.clear();
  resolvedBuckets.clear();
}

export function useEntityDetails(slug: string | null): {
  state: EntityDetailsState | undefined;
  retry: () => void;
} {
  const locale = getLocale();
  const bucket = slug ? detailBucketForSlug(slug) : null;
  const key = slug && `${locale}/${slug}`;
  const cachedBucket = bucket
    ? resolvedBuckets.get(bucketUrl(locale, bucket))
    : undefined;
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{
    key: string;
    attempt: number;
    state: EntityDetailsState;
  } | null>(null);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!slug || !bucket || !key) return;
    if (resolvedBuckets.has(bucketUrl(locale, bucket))) return;
    let isCurrent = true;
    loadDetailBucket(bucket, locale).then(
      (data) => {
        if (isCurrent) {
          setSettled({
            key,
            attempt,
            state: { status: 'ready', details: data[slug] ?? null },
          });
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
  }, [attempt, bucket, key, locale, slug]);

  if (!key || !slug) return { state: undefined, retry };
  if (cachedBucket) {
    return {
      state: { status: 'ready', details: cachedBucket[slug] ?? null },
      retry,
    };
  }
  const state =
    settled?.key === key && settled.attempt === attempt
      ? settled.state
      : ({ status: 'loading' } as const);
  return { state, retry };
}
