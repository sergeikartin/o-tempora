import type {
  CheckVerdict,
  ProfileDraft,
  ProfilePatch,
} from '../profile-model/index.ts';

// Normalizes a blocker path such as `keyMoments[0].text` or `interestingFacts.1.sourceUrl`
// to its patchable slot (`overview`, `keyMoments.0`, `interestingFacts.1`, `connections.2`).
export function normalizePatchTarget(rawPath: string): string | undefined {
  const cleaned = rawPath
    .trim()
    .replace(/\[(\d+)\]/g, '.$1')
    .replace(/^\.+/, '');
  if (cleaned === 'overview' || cleaned.startsWith('overview.')) {
    return 'overview';
  }
  const match =
    /^(keyMoments|interestingFacts|connections)\.(\d+)(?:\.|$)/.exec(cleaned);
  if (match?.[1] && match[2]) {
    return `${match[1]}.${match[2]}`;
  }
  // Allow section-level blockers like "connections" to cover any index in that section.
  if (
    cleaned === 'keyMoments' ||
    cleaned === 'interestingFacts' ||
    cleaned === 'connections'
  ) {
    return cleaned;
  }
  return undefined;
}

export interface ApplyPatchResult {
  draft: ProfileDraft;
  patchedPaths: string[];
}

export type ApplyProfilePatchOptions =
  | { mode?: 'revise'; check: CheckVerdict }
  | { mode: 'polish' };

function isTargetAllowed(
  target: string,
  allowedTargets: ReadonlySet<string>,
): boolean {
  if (allowedTargets.has(target)) return true;
  const section = target.split('.')[0];
  return section !== undefined && allowedTargets.has(section);
}

// Applies a field-only patch to a Profile draft:
// - `revise` mode restricts edits strictly to paths flagged in `check.blockers`.
// - `polish` mode (checker's language-only polish) applies without a `revise`
//   verdict and rejects `null` drops so no checked item disappears (and Russian
//   array lengths stay aligned with English).
export function applyProfilePatch(
  draft: ProfileDraft,
  patch: ProfilePatch,
  options: ApplyProfilePatchOptions,
): ApplyPatchResult {
  const isPolish = options.mode === 'polish';
  let allowedTargets: Set<string> | undefined;

  if (!isPolish) {
    const { check } = options;
    if (check.verdict !== 'revise' || check.blockers.length === 0) {
      throw new Error(
        `Cannot apply patch when check verdict is "${check.verdict}" with ${check.blockers.length} blockers`,
      );
    }
    allowedTargets = new Set<string>();
    for (const blocker of check.blockers) {
      const normalized = normalizePatchTarget(blocker.path);
      if (normalized) allowedTargets.add(normalized);
    }
  }

  const touchedPaths: string[] = [];
  const disallowed: string[] = [];

  if (patch.overview !== undefined) {
    touchedPaths.push('overview');
    if (allowedTargets && !isTargetAllowed('overview', allowedTargets)) {
      disallowed.push('overview');
    }
  }

  const next: ProfileDraft = {
    ...draft,
    ...(patch.overview !== undefined ? { overview: patch.overview } : {}),
    keyMoments: [...draft.keyMoments],
    interestingFacts: [...draft.interestingFacts],
    connections: [...draft.connections],
  };

  function applySection<T>(
    section: 'keyMoments' | 'interestingFacts' | 'connections',
    entries: Record<string, T | null> | undefined,
    items: T[],
  ): T[] {
    if (!entries) return items;
    const dropIndices = new Set<number>();
    const updated = [...items];

    for (const [key, value] of Object.entries(entries)) {
      const index = Number(key);
      const target = `${section}.${index}`;
      touchedPaths.push(target);
      if (allowedTargets && !isTargetAllowed(target, allowedTargets)) {
        disallowed.push(target);
        continue;
      }
      if (!Number.isInteger(index) || index < 0 || index >= updated.length) {
        throw new Error(
          `Patch index out of range: ${target} (draft has ${updated.length} items)`,
        );
      }
      if (value === null) {
        if (isPolish) {
          throw new Error(`Polish patch cannot drop array item: ${target}`);
        }
        dropIndices.add(index);
      } else {
        updated[index] = value;
      }
    }

    return dropIndices.size > 0
      ? updated.filter((_, index) => !dropIndices.has(index))
      : updated;
  }

  next.keyMoments = applySection(
    'keyMoments',
    patch.keyMoments,
    next.keyMoments,
  );
  next.interestingFacts = applySection(
    'interestingFacts',
    patch.interestingFacts,
    next.interestingFacts,
  );
  next.connections = applySection(
    'connections',
    patch.connections,
    next.connections,
  );

  if (allowedTargets && disallowed.length > 0) {
    throw new Error(
      `Patch modifies unflagged path(s): ${disallowed.join(', ')}. Allowed blocker paths: ${[...allowedTargets].sort().join(', ')}`,
    );
  }

  return { draft: next, patchedPaths: touchedPaths.sort() };
}
