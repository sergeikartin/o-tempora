import {
  type DetailBucket,
  detailBucketForSlug,
  type EntityDetails,
  type Profile,
} from '../types';

export interface EntityContentStore {
  getCachedProfile(locale: string, slug: string): Profile | undefined;
  loadProfile(locale: string, slug: string): Promise<Profile>;
  // `undefined` means the Detail bucket has not loaded yet; `null` means it
  // loaded and has no entry for `slug`.
  getCachedDetails(
    locale: string,
    slug: string,
  ): EntityDetails | null | undefined;
  loadDetails(locale: string, slug: string): Promise<EntityDetails | null>;
}

export interface HttpEntityContentStoreOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

function normalizeBaseUrl(baseUrl: string): string {
  if (!baseUrl) return '/';
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

export function createHttpEntityContentStore(
  options: HttpEntityContentStoreOptions = {},
): EntityContentStore {
  const prefix = normalizeBaseUrl(options.baseUrl ?? import.meta.env.BASE_URL);
  const doFetch: typeof fetch =
    options.fetchImpl ?? ((input, init) => fetch(input, init));

  // One request per URL per store instance; failed requests are evicted so
  // retrying or reopening refetches. Resolved payloads stay cached
  // synchronously so revisiting a Profile or opening another entity in the same
  // Detail bucket renders without a loading flash.
  const requests = new Map<string, Promise<unknown>>();
  const resolved = new Map<string, unknown>();

  function loadCachedJson<T>(url: string): Promise<T> {
    if (resolved.has(url)) {
      return Promise.resolve(resolved.get(url) as T);
    }
    let request = requests.get(url) as Promise<T> | undefined;
    if (!request) {
      request = doFetch(url)
        .then((response) => {
          if (!response.ok) throw new Error(`${url}: ${response.status}`);
          return response.json() as Promise<T>;
        })
        .then((data) => {
          resolved.set(url, data);
          requests.delete(url);
          return data;
        });
      request.catch(() => requests.delete(url));
      requests.set(url, request);
    }
    return request;
  }

  function profileUrl(locale: string, slug: string): string {
    return `${prefix}profiles/${locale}/${slug}.json`;
  }

  function detailsUrl(locale: string, slug: string): string {
    return `${prefix}details/${locale}/${detailBucketForSlug(slug)}.json`;
  }

  return {
    getCachedProfile(locale, slug) {
      return resolved.get(profileUrl(locale, slug)) as Profile | undefined;
    },
    loadProfile(locale, slug) {
      return loadCachedJson<Profile>(profileUrl(locale, slug));
    },
    getCachedDetails(locale, slug) {
      const bucket = resolved.get(detailsUrl(locale, slug)) as
        | DetailBucket
        | undefined;
      if (bucket === undefined) return undefined;
      return bucket[slug] ?? null;
    },
    loadDetails(locale, slug) {
      return loadCachedJson<DetailBucket>(detailsUrl(locale, slug)).then(
        (bucket) => bucket[slug] ?? null,
      );
    },
  };
}

export type MemoryContentEntry<T> = T | Promise<T> | (() => T | Promise<T>);

export interface MemoryEntityContentStoreOptions {
  // Keyed by `${locale}/${slug}` or bare `${slug}` (matches any locale).
  profiles?: Record<string, MemoryContentEntry<Profile>>;
  details?: Record<string, MemoryContentEntry<EntityDetails | null>>;
  // When true, plain values are available synchronously before the first load.
  eager?: boolean;
}

function isPromiseLike<T>(value: unknown): value is Promise<T> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'then' in value &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

export function createMemoryEntityContentStore(
  options: MemoryEntityContentStoreOptions = {},
): EntityContentStore {
  const profileEntries = options.profiles ?? {};
  const detailEntries = options.details ?? {};
  const eager = options.eager ?? false;

  const resolvedProfiles = new Map<string, Profile>();
  const inFlightProfiles = new Map<string, Promise<Profile>>();
  const resolvedDetails = new Map<string, EntityDetails | null>();
  const inFlightDetails = new Map<string, Promise<EntityDetails | null>>();

  function lookup<T>(
    entries: Record<string, MemoryContentEntry<T>>,
    locale: string,
    slug: string,
  ): { found: true; entry: MemoryContentEntry<T> } | { found: false } {
    const localizedKey = `${locale}/${slug}`;
    if (Object.hasOwn(entries, localizedKey)) {
      return {
        found: true,
        entry: entries[localizedKey] as MemoryContentEntry<T>,
      };
    }
    if (Object.hasOwn(entries, slug)) {
      return { found: true, entry: entries[slug] as MemoryContentEntry<T> };
    }
    return { found: false };
  }

  function resolveEntry<T>(entry: MemoryContentEntry<T>): Promise<T> {
    try {
      const value =
        typeof entry === 'function' ? (entry as () => T | Promise<T>)() : entry;
      return Promise.resolve(value);
    } catch (error) {
      return Promise.reject(error);
    }
  }

  return {
    getCachedProfile(locale, slug) {
      const key = `${locale}/${slug}`;
      if (resolvedProfiles.has(key)) return resolvedProfiles.get(key);
      if (eager) {
        const hit = lookup(profileEntries, locale, slug);
        if (
          hit.found &&
          typeof hit.entry !== 'function' &&
          !isPromiseLike(hit.entry)
        ) {
          return hit.entry;
        }
      }
      return undefined;
    },
    loadProfile(locale, slug) {
      const key = `${locale}/${slug}`;
      const cached = this.getCachedProfile(locale, slug);
      if (cached !== undefined) return Promise.resolve(cached);

      const existing = inFlightProfiles.get(key);
      if (existing) return existing;

      const hit = lookup(profileEntries, locale, slug);
      if (!hit.found) {
        return Promise.reject(new Error(`Profile not found: ${key}`));
      }

      const promise = resolveEntry(hit.entry).then((profile) => {
        resolvedProfiles.set(key, profile);
        inFlightProfiles.delete(key);
        return profile;
      });
      promise.catch(() => inFlightProfiles.delete(key));
      inFlightProfiles.set(key, promise);
      return promise;
    },
    getCachedDetails(locale, slug) {
      const key = `${locale}/${slug}`;
      if (resolvedDetails.has(key)) return resolvedDetails.get(key);
      if (eager) {
        const hit = lookup(detailEntries, locale, slug);
        if (
          hit.found &&
          typeof hit.entry !== 'function' &&
          !isPromiseLike(hit.entry)
        ) {
          return hit.entry;
        }
      }
      return undefined;
    },
    loadDetails(locale, slug) {
      const key = `${locale}/${slug}`;
      const cached = this.getCachedDetails(locale, slug);
      if (cached !== undefined) return Promise.resolve(cached);

      const existing = inFlightDetails.get(key);
      if (existing) return existing;

      const hit = lookup(detailEntries, locale, slug);
      const promise = (
        hit.found ? resolveEntry(hit.entry) : Promise.resolve(null)
      ).then((details) => {
        resolvedDetails.set(key, details);
        inFlightDetails.delete(key);
        return details;
      });
      promise.catch(() => inFlightDetails.delete(key));
      inFlightDetails.set(key, promise);
      return promise;
    },
  };
}

export const defaultEntityContentStore = createHttpEntityContentStore();
