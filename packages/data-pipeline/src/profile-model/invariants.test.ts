import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  computeEnglishSourceHash,
  type ProfileSubject,
  readCommittedProfiles,
  type StoredProfile,
  validateCommittedProfile,
} from './index.ts';

const NEWTON: ProfileSubject = {
  qid: 'Q935',
  lane: 'people',
  slug: 'isaac-newton',
  name: 'Isaac Newton',
  dateSpan: { startYear: 1643, endYear: 1727 },
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Isaac_Newton',
  fameScore: 95,
  detailLevel: 1,
};

const LEIBNIZ: ProfileSubject = {
  qid: 'Q9047',
  lane: 'people',
  slug: 'gottfried-wilhelm-leibniz',
  name: 'Gottfried Wilhelm Leibniz',
  dateSpan: { startYear: 1646, endYear: 1716 },
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Gottfried_Wilhelm_Leibniz',
  fameScore: 85,
  detailLevel: 3,
};

const SUBJECT_BY_QID = new Map<string, ProfileSubject>([
  [NEWTON.qid, NEWTON],
  [LEIBNIZ.qid, LEIBNIZ],
]);

function makeProfile(overrides: Partial<StoredProfile> = {}): StoredProfile {
  return {
    overview: 'Newton was an **English** physicist.',
    keyMoments: [
      {
        date: '1687',
        title: 'Principia',
        text: 'Published the **Principia**.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Isaac_Newton',
      },
    ],
    interestingFacts: [
      { text: 'He served at the Royal Mint.', isLegend: false },
    ],
    connections: [{ qid: 'Q9047', reason: 'Calculus priority dispute.' }],
    meta: {
      qid: 'Q935',
      locale: 'en',
      subjectDates: '1643–1727',
      approvedAt: '2026-12-25T00:00:00.000Z',
    },
    ...overrides,
  };
}

test('validateCommittedProfile categorizes membership, path, markup, connection, and freshness findings', () => {
  const clean = validateCommittedProfile({
    profile: makeProfile(),
    label: 'people/Q935-isaac-newton.en.json',
    subjectByQid: SUBJECT_BY_QID,
    filePath: '/repo/data/raw/profiles/people/Q935-isaac-newton.en.json',
  });
  assert.equal(clean.membershipError, undefined);
  assert.deepEqual(clean.pathIssues, []);
  assert.deepEqual(clean.markupErrors, []);
  assert.deepEqual(clean.connectionIssues, []);
  assert.deepEqual(clean.freshness, { fresh: true });

  const unknown = validateCommittedProfile({
    profile: makeProfile({
      meta: {
        qid: 'Q404',
        locale: 'en',
        subjectDates: '1643–1727',
        approvedAt: '2026-12-25T00:00:00.000Z',
      },
    }),
    label: 'people/Q404-nobody.en.json',
    subjectByQid: SUBJECT_BY_QID,
  });
  assert.match(unknown.membershipError ?? '', /Q404 is not an entity/);

  const defective = validateCommittedProfile({
    profile: makeProfile({
      overview: 'Bad *italic* markup.',
      connections: [
        { qid: 'Q935', reason: 'Self.' },
        { qid: 'Q404', reason: 'Missing.' },
        { qid: 'Q9047', reason: 'First.' },
        { qid: 'Q9047', reason: 'Duplicate.' },
      ],
      meta: {
        qid: 'Q935',
        locale: 'en',
        subjectDates: '1643–1726',
        approvedAt: '2026-12-25T00:00:00.000Z',
      },
    }),
    label: 'milestones/Q935-wrong-slug.en.json',
    subjectByQid: SUBJECT_BY_QID,
    filePath: '/repo/data/raw/profiles/milestones/Q935-wrong-slug.en.json',
  });
  assert.equal(defective.pathIssues.length, 1);
  assert.match(
    defective.pathIssues[0] ?? '',
    /expected path people\/Q935-isaac-newton\.en\.json/,
  );
  assert.equal(defective.markupErrors.length, 1);
  assert.match(
    defective.markupErrors[0] ?? '',
    /markup other than \*\*bold\*\*/,
  );
  assert.equal(defective.connectionIssues.length, 3);
  assert.equal(defective.freshness.fresh, false);
  if (!defective.freshness.fresh) {
    assert.equal(defective.freshness.code, 'subject-dates-mismatch');
  }
});

test('validateCommittedProfile checks Russian sourceHash against English profile', () => {
  const en = makeProfile();
  const ruFresh = makeProfile({
    overview: 'Ньютон был **английским** физиком.',
    meta: {
      qid: 'Q935',
      locale: 'ru',
      subjectDates: '1643–1727',
      approvedAt: '2026-12-25T00:00:00.000Z',
      sourceHash: computeEnglishSourceHash(en),
    },
  });
  const ok = validateCommittedProfile({
    profile: ruFresh,
    label: 'people/Q935-isaac-newton.ru.json',
    subjectByQid: SUBJECT_BY_QID,
    englishProfile: en,
  });
  assert.deepEqual(ok.freshness, { fresh: true });

  const stale = validateCommittedProfile({
    profile: {
      ...ruFresh,
      meta: { ...ruFresh.meta, sourceHash: '0000000000000000' },
    },
    label: 'people/Q935-isaac-newton.ru.json',
    subjectByQid: SUBJECT_BY_QID,
    englishProfile: en,
  });
  assert.equal(stale.freshness.fresh, false);
  if (!stale.freshness.fresh) {
    assert.equal(stale.freshness.code, 'source-hash-mismatch');
  }
});

test('readCommittedProfiles reads valid locale files and rejects invalid schemas', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profile-model-store-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'people'), { recursive: true });
  await writeFile(
    path.join(root, 'people', 'Q935-isaac-newton.en.json'),
    JSON.stringify(makeProfile()),
  );
  await writeFile(path.join(root, 'people', 'README.txt'), 'ignored');

  const records = await readCommittedProfiles(root);
  assert.deepEqual(
    records.map((record) => record.fileName),
    ['people/Q935-isaac-newton.en.json'],
  );

  await writeFile(
    path.join(root, 'people', 'Q9047-bad.en.json'),
    JSON.stringify({ overview: 'missing required fields' }),
  );
  await assert.rejects(
    readCommittedProfiles(root),
    /people\/Q9047-bad\.en\.json:/,
  );
});
