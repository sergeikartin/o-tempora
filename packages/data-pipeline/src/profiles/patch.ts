import type { CheckVerdict, ProfileDraft, ProfilePatch } from './schemas.ts';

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

function isTargetAllowed(
  target: string,
  allowedTargets: ReadonlySet<string>,
): boolean {
  if (allowedTargets.has(target)) return true;
  const section = target.split('.')[0];
  return section !== undefined && allowedTargets.has(section);
}

// Applies a field-only revision patch strictly within the paths flagged in `check.blockers`.
// Untouched passages remain verbatim identical.
export function applyProfilePatch(
  draft: ProfileDraft,
  check: CheckVerdict,
  patch: ProfilePatch,
): ApplyPatchResult {
  if (check.verdict !== 'revise' || check.blockers.length === 0) {
    throw new Error(
      `Cannot apply patch when check verdict is "${check.verdict}" with ${check.blockers.length} blockers`,
    );
  }

  const allowedTargets = new Set<string>();
  for (const blocker of check.blockers) {
    const normalized = normalizePatchTarget(blocker.path);
    if (normalized) allowedTargets.add(normalized);
  }

  const touchedPaths: string[] = [];
  const disallowed: string[] = [];

  if (patch.overview !== undefined) {
    touchedPaths.push('overview');
    if (!isTargetAllowed('overview', allowedTargets)) {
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
      if (!isTargetAllowed(target, allowedTargets)) {
        disallowed.push(target);
        continue;
      }
      if (!Number.isInteger(index) || index < 0 || index >= updated.length) {
        throw new Error(
          `Patch index out of range: ${target} (draft has ${updated.length} items)`,
        );
      }
      if (value === null) {
        dropIndices.add(index);
      } else {
        updated[index] = value;
      }
    }

    return updated.filter((_, index) => !dropIndices.has(index));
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

  if (disallowed.length > 0) {
    throw new Error(
      `Patch modifies unflagged path(s): ${disallowed.join(', ')}. Allowed blocker paths: ${[...allowedTargets].sort().join(', ')}`,
    );
  }

  return { draft: next, patchedPaths: touchedPaths.sort() };
}

// Applies a Russian language/calque polish patch directly without a prior `revise` verdict.
// Rejects `null` drops so Russian array lengths stay aligned with English; callers must
// still run full `validateDraft` before saving.
export function applyProfilePolishPatch(
  draft: ProfileDraft,
  patch: ProfilePatch,
): ApplyPatchResult {
  const touchedPaths: string[] = [];

  if (patch.overview !== undefined) {
    touchedPaths.push('overview');
  }

  const next: ProfileDraft = {
    ...draft,
    ...(patch.overview !== undefined ? { overview: patch.overview } : {}),
    keyMoments: [...draft.keyMoments],
    interestingFacts: [...draft.interestingFacts],
    connections: [...draft.connections],
  };

  function applyPolishSection<T>(
    section: 'keyMoments' | 'interestingFacts' | 'connections',
    entries: Record<string, T | null> | undefined,
    items: T[],
  ): T[] {
    if (!entries) return items;
    const updated = [...items];

    for (const [key, value] of Object.entries(entries)) {
      const index = Number(key);
      const target = `${section}.${index}`;
      touchedPaths.push(target);
      if (!Number.isInteger(index) || index < 0 || index >= updated.length) {
        throw new Error(
          `Patch index out of range: ${target} (draft has ${updated.length} items)`,
        );
      }
      if (value === null) {
        throw new Error(`Polish patch cannot drop array item: ${target}`);
      }
      updated[index] = value;
    }

    return updated;
  }

  next.keyMoments = applyPolishSection(
    'keyMoments',
    patch.keyMoments,
    next.keyMoments,
  );
  next.interestingFacts = applyPolishSection(
    'interestingFacts',
    patch.interestingFacts,
    next.interestingFacts,
  );
  next.connections = applyPolishSection(
    'connections',
    patch.connections,
    next.connections,
  );

  return { draft: next, patchedPaths: touchedPaths.sort() };
}
