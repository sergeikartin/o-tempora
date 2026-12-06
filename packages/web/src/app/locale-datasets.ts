import { logError } from '../shared/lib/log-error';
import { getLocale } from '../shared/paraglide/runtime.js';
import type {
  ConflictEntry,
  MarkDataset,
  Milestone,
  Person,
} from '../shared/types';

export type LocaleDatasets = MarkDataset;

// A tripwire for schema drift between the pipeline's output and the frontend:
// a missing id or non-finite year would otherwise crash deep inside D3
// rendering with no clear cause.
function primaryYear(entry: Person | ConflictEntry | Milestone): unknown {
  if ('lifespan' in entry) return entry.lifespan.start.year;
  if ('period' in entry) return entry.period.start.year;
  return entry.at.year;
}

export function validateEntries<T extends Person | ConflictEntry | Milestone>(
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

type Locale = 'en' | 'ru';
type MarkTier = 'core' | 'extended';

type DatasetModule = { default: unknown };
type Importer = () => Promise<DatasetModule>;

// Vite needs literal import paths to emit one chunk per tier and locale.
const IMPORTERS: Record<MarkTier, Record<Locale, Importer>> = {
  core: {
    en: () => import('@o-tempora/shared-types/src/data/marks.core.json'),
    ru: () => import('@o-tempora/shared-types/src/data/marks.core.ru.json'),
  },
  extended: {
    en: () => import('@o-tempora/shared-types/src/data/marks.extended.json'),
    ru: () => import('@o-tempora/shared-types/src/data/marks.extended.ru.json'),
  },
};

async function loadTier(
  tier: MarkTier,
  locale: Locale,
): Promise<LocaleDatasets> {
  const module = await IMPORTERS[tier][locale]();
  const data = module.default as MarkDataset;
  return {
    people: validateEntries(data.people, 'person'),
    conflicts: validateEntries(data.conflicts, 'conflict'),
    milestones: validateEntries(data.milestones, 'milestone'),
  };
}

// Core tier (Levels 1+2). Started at module scope so the fetch overlaps the
// initial render.
export const localeDatasetsPromise: Promise<LocaleDatasets> = loadTier(
  'core',
  getLocale(),
);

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

let startExtendedLoad: () => void;

// Extended tier (Levels 3+4) starts at idle or on explicit request (Detail
// Level switch, Search query, or off-level Entity Link / Connection).
// Save-Data and slow connections wait for an explicit request.
export const extendedDatasetPromise: Promise<LocaleDatasets> = new Promise(
  (resolve, reject) => {
    startExtendedLoad = () => {
      startExtendedLoad = () => {};
      loadTier('extended', getLocale()).then(resolve, reject);
    };
    if (typeof window === 'undefined') {
      startExtendedLoad();
      return;
    }
    if (isSaveDataOrSlowConnection()) return;
    const schedule =
      window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 2000));
    schedule(() => startExtendedLoad(), { timeout: 4000 });
  },
);

// The idle prefetch can fail before the app mounts. Report failures once while
// leaving the original promise available for subscribers to handle.
extendedDatasetPromise.catch((error: unknown) =>
  logError(error, { detailLevel: 'extended' }),
);

export function requestExtendedLoad(): void {
  startExtendedLoad();
}
