import { use, useCallback, useEffect, useMemo, useState } from 'react';
import { logError } from '../lib/log-error';
import { getLocale } from '../paraglide/runtime.js';
import type { Conflict, MarkDataset, Milestone, Person } from '../types';

export type LocaleDatasets = MarkDataset;
export type ExtendedDatasetStatus = 'loading' | 'ready' | 'failed';

type Locale = 'en' | 'ru';
type MarkTier = 'core' | 'extended';
type DatasetModule = { default: unknown };
type Importer = () => Promise<DatasetModule>;

export interface LoadCoreOptions {
  skipExtendedPrefetch?: boolean;
}

export interface DatasetLoader {
  getCachedCore(): LocaleDatasets | undefined;
  loadCore(options?: LoadCoreOptions): Promise<LocaleDatasets>;
  loadExtended(): Promise<LocaleDatasets>;
  requestExtended(): void;
}

// A tripwire for schema drift between the pipeline's output and the frontend:
// a missing id or non-finite year would otherwise crash deep inside D3
// rendering with no clear cause.
function primaryYear(entry: Person | Conflict | Milestone): unknown {
  if ('lifespan' in entry) return entry.lifespan.start.year;
  if ('period' in entry) return entry.period.start.year;
  return entry.at.year;
}

export function validateEntries<T extends Person | Conflict | Milestone>(
  entries: T[],
  entityType: string,
): T[] {
  return entries.filter((entry) => {
    if (!entry.id || !entry.name) {
      logError(new Error(`${entityType} entry missing id or name`), {
        entityType,
        entry,
      });
      return false;
    }
    const year = primaryYear(entry);
    if (typeof year !== 'number' || !Number.isFinite(year)) {
      logError(new Error(`${entityType} entry has a non-finite date`), {
        entityType,
        id: entry.id,
        year,
      });
      return false;
    }
    return true;
  });
}

export function mergeDatasets(
  base: LocaleDatasets,
  extra: LocaleDatasets | null,
): LocaleDatasets {
  if (!extra) return base;
  return {
    people: base.people.concat(extra.people),
    conflicts: base.conflicts.concat(extra.conflicts),
    milestones: base.milestones.concat(extra.milestones),
  };
}

// Vite needs literal import paths to emit one chunk per tier and locale.
const VITE_IMPORTERS: Record<MarkTier, Record<Locale, Importer>> = {
  core: {
    en: () => import('@o-tempora/data-pipeline/data/marks.core.json'),
    ru: () => import('@o-tempora/data-pipeline/data/marks.core.ru.json'),
  },
  extended: {
    en: () => import('@o-tempora/data-pipeline/data/marks.extended.json'),
    ru: () => import('@o-tempora/data-pipeline/data/marks.extended.ru.json'),
  },
};

async function loadTier(
  tier: MarkTier,
  locale: Locale,
  importers: Record<MarkTier, Record<Locale, Importer>>,
): Promise<LocaleDatasets> {
  const module = await importers[tier][locale]();
  const data = module.default as MarkDataset;
  return {
    people: validateEntries(data.people, 'person'),
    conflicts: validateEntries(data.conflicts, 'conflict'),
    milestones: validateEntries(data.milestones, 'milestone'),
  };
}

interface NetworkInformation {
  saveData?: boolean;
  effectiveType?: string;
}

function isSaveDataOrSlowConnection(): boolean {
  const connection = (
    navigator as Navigator & { connection?: NetworkInformation }
  ).connection;
  if (!connection) return false;
  return (
    connection.saveData === true ||
    connection.effectiveType === 'slow-2g' ||
    connection.effectiveType === '2g'
  );
}

function defaultScheduleIdle(callback: () => void): void {
  const schedule =
    window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 2000));
  schedule(callback, { timeout: 4000 });
}

export interface ViteDatasetLoaderOptions {
  locale?: Locale;
  importers?: Record<MarkTier, Record<Locale, Importer>>;
  isSlowConnection?: () => boolean;
  scheduleIdle?: (callback: () => void) => void;
}

export function createViteDatasetLoader(
  options: ViteDatasetLoaderOptions = {},
): DatasetLoader {
  const importers = options.importers ?? VITE_IMPORTERS;
  const checkSlowConnection =
    options.isSlowConnection ?? isSaveDataOrSlowConnection;
  const scheduleIdle = options.scheduleIdle ?? defaultScheduleIdle;

  let resolvedLocale: Locale | null = options.locale ?? null;
  let coreCache: LocaleDatasets | undefined;
  let corePromise: Promise<LocaleDatasets> | null = null;
  let extendedPromise: Promise<LocaleDatasets> | null = null;
  let triggerExtended: (() => void) | null = null;
  let extendedStarted = false;
  let idleScheduled = false;

  function getTargetLocale(): Locale {
    if (!resolvedLocale) resolvedLocale = getLocale();
    return resolvedLocale;
  }

  function ensureExtendedPromise(): Promise<LocaleDatasets> {
    if (extendedPromise) return extendedPromise;
    const pending = new Promise<LocaleDatasets>((resolve, reject) => {
      triggerExtended = () => {
        if (extendedStarted) return;
        extendedStarted = true;
        loadTier('extended', getTargetLocale(), importers).then(
          resolve,
          (error: unknown) => {
            if (extendedPromise === pending) {
              extendedPromise = null;
              triggerExtended = null;
              extendedStarted = false;
            }
            reject(error);
          },
        );
      };
    });
    // The idle prefetch can fail before the app mounts. Report failures once
    // per failed attempt while leaving the promise available for subscribers.
    pending.catch((error: unknown) =>
      logError(error, { detailLevel: 'extended' }),
    );
    extendedPromise = pending;
    return extendedPromise;
  }

  function startExtended(): void {
    ensureExtendedPromise();
    triggerExtended?.();
  }

  // Extended tier starts at idle or on explicit request (Search focus/query,
  // Profile/Overview Page mount, or off-tier Entity Link). Save-Data and slow
  // connections wait for an explicit request; `idleScheduled` stays latched so
  // a failed idle prefetch does not auto-loop.
  function scheduleIdlePrefetch(): void {
    if (idleScheduled || extendedStarted) return;
    idleScheduled = true;
    if (typeof window === 'undefined') return;
    if (checkSlowConnection()) return;
    scheduleIdle(() => startExtended());
  }

  return {
    getCachedCore() {
      return coreCache;
    },
    loadCore(loadOptions?: LoadCoreOptions) {
      if (!corePromise) {
        const pending = loadTier('core', getTargetLocale(), importers).then(
          (data) => {
            coreCache = data;
            return data;
          },
          (error: unknown) => {
            if (corePromise === pending) corePromise = null;
            throw error;
          },
        );
        corePromise = pending;
        if (!loadOptions?.skipExtendedPrefetch) {
          scheduleIdlePrefetch();
        }
      }
      return corePromise;
    },
    loadExtended() {
      const promise = ensureExtendedPromise();
      scheduleIdlePrefetch();
      return promise;
    },
    requestExtended() {
      startExtended();
    },
  };
}

export type MemoryDatasetEntry =
  | LocaleDatasets
  | Promise<LocaleDatasets>
  | (() => LocaleDatasets | Promise<LocaleDatasets>);

export interface MemoryDatasetLoaderOptions {
  core: MemoryDatasetEntry;
  extended?: MemoryDatasetEntry;
  // When true, extended waits until `requestExtended()` is called before
  // resolving (simulating Save-Data / slow-connection deferral).
  waitForRequest?: boolean;
}

const EMPTY_DATASETS: LocaleDatasets = {
  people: [],
  conflicts: [],
  milestones: [],
};

function isPromiseLike<T>(value: unknown): value is Promise<T> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'then' in value &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

function resolveMemoryEntry(
  entry: MemoryDatasetEntry,
): Promise<LocaleDatasets> {
  try {
    const value = typeof entry === 'function' ? entry() : entry;
    return Promise.resolve(value);
  } catch (error) {
    return Promise.reject(error);
  }
}

export function createMemoryDatasetLoader(
  options: MemoryDatasetLoaderOptions,
): DatasetLoader {
  const extendedEntry = options.extended ?? EMPTY_DATASETS;
  const waitForRequest = options.waitForRequest ?? false;

  let coreCache: LocaleDatasets | undefined =
    typeof options.core === 'function' ||
    isPromiseLike<LocaleDatasets>(options.core)
      ? undefined
      : options.core;
  let corePromise: Promise<LocaleDatasets> | null = null;
  let extendedPromise: Promise<LocaleDatasets> | null = null;
  let triggerExtended: (() => void) | null = null;
  let extendedStarted = false;

  function ensureExtendedPromise(): Promise<LocaleDatasets> {
    if (extendedPromise) return extendedPromise;
    if (!waitForRequest) {
      extendedStarted = true;
      const pending = resolveMemoryEntry(extendedEntry).catch(
        (error: unknown) => {
          if (extendedPromise === pending) {
            extendedPromise = null;
            extendedStarted = false;
          }
          throw error;
        },
      );
      extendedPromise = pending;
      return extendedPromise;
    }
    const pending = new Promise<LocaleDatasets>((resolve, reject) => {
      triggerExtended = () => {
        if (extendedStarted) return;
        extendedStarted = true;
        resolveMemoryEntry(extendedEntry).then(resolve, (error: unknown) => {
          if (extendedPromise === pending) {
            extendedPromise = null;
            triggerExtended = null;
            extendedStarted = false;
          }
          reject(error);
        });
      };
    });
    extendedPromise = pending;
    return extendedPromise;
  }

  return {
    getCachedCore() {
      return coreCache;
    },
    loadCore() {
      if (!corePromise) {
        const pending = resolveMemoryEntry(options.core).then(
          (data) => {
            coreCache = data;
            return data;
          },
          (error: unknown) => {
            if (corePromise === pending) corePromise = null;
            throw error;
          },
        );
        corePromise = pending;
      }
      return corePromise;
    },
    loadExtended() {
      return ensureExtendedPromise();
    },
    requestExtended() {
      ensureExtendedPromise();
      triggerExtended?.();
    },
  };
}

export const defaultDatasetLoader = createViteDatasetLoader();

export interface UseLocaleDatasetsOptions {
  // Load the extended tier immediately on mount (used by Profile & Overview Pages).
  eagerExtended?: boolean;
  // Skip loading/prefetching `marks.extended` when the page only reads `marks.core`
  // (e.g. curated Profiles Directory).
  skipExtended?: boolean;
}

export interface LocaleDatasetsResult {
  datasets: LocaleDatasets;
  extendedStatus: ExtendedDatasetStatus;
  requestExtended: () => void;
}

// Chunk membership controls delivery (`core` eager, `extended` idle/on-demand).
export function useLocaleDatasets(
  loader: DatasetLoader = defaultDatasetLoader,
  options: UseLocaleDatasetsOptions = {},
): LocaleDatasetsResult {
  const { eagerExtended = false, skipExtended = false } = options;
  const core =
    loader.getCachedCore() ??
    use(
      loader.loadCore(
        skipExtended ? { skipExtendedPrefetch: true } : undefined,
      ),
    );
  const [extendedState, setExtendedState] = useState<{
    loader: DatasetLoader;
    value: LocaleDatasets | 'failed';
  } | null>(null);

  useEffect(() => {
    if (skipExtended) return;
    let cancelled = false;
    if (eagerExtended) loader.requestExtended();
    loader.loadExtended().then(
      (data) => {
        if (!cancelled) setExtendedState({ loader, value: data });
      },
      () => {
        if (!cancelled) setExtendedState({ loader, value: 'failed' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [loader, eagerExtended, skipExtended]);

  const requestExtended = useCallback(() => {
    loader.requestExtended();
  }, [loader]);

  const extended =
    extendedState?.loader === loader ? extendedState.value : null;

  const datasets = useMemo(
    () => mergeDatasets(core, extended === 'failed' ? null : extended),
    [core, extended],
  );

  const extendedStatus: ExtendedDatasetStatus =
    extended === null ? 'loading' : extended === 'failed' ? 'failed' : 'ready';

  return {
    datasets,
    extendedStatus,
    requestExtended,
  };
}
