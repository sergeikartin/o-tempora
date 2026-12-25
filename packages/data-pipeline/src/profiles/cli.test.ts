import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  type CheckVerdict,
  type ProfileDraft,
  type ProfileSubject,
  StoredProfileSchema,
  writeJsonFile,
} from '../profile-model/index.ts';
import { runProfilesCli } from './index.ts';
import { workFile } from './store.ts';
import { createProfileWorkspace, type ProfileWorkspace } from './workflow.ts';

const SUBJECTS: ProfileSubject[] = [
  {
    qid: 'Q937',
    lane: 'people',
    slug: 'albert-einstein',
    name: 'Albert Einstein',
    tagline: 'German-born theoretical physicist',
    dateSpan: { startYear: 1879, endYear: 1955 },
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Albert_Einstein',
    fameScore: 98,
    detailLevel: 1,
    ru: { name: 'Альберт Эйнштейн' },
  },
  {
    qid: 'Q9021',
    lane: 'people',
    slug: 'max-planck',
    name: 'Max Planck',
    tagline: 'German theoretical physicist',
    dateSpan: { startYear: 1858, endYear: 1947 },
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Max_Planck',
    fameScore: 86,
    detailLevel: 3,
    ru: { name: 'Макс Планк' },
  },
];

function sampleEnDraft(overrides: Partial<ProfileDraft> = {}): ProfileDraft {
  return {
    qid: 'Q937',
    subjectDates: '1879–1955',
    overview: 'Albert Einstein reshaped **modern physics**.',
    keyMoments: [
      {
        date: '1905',
        title: 'Miracle year',
        text: 'He published **special relativity** in Bern.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Albert_Einstein#1905',
      },
    ],
    interestingFacts: [
      {
        text: 'He co-patented a **1930** refrigerator with Leó Szilárd.',
        isLegend: false,
        sourceUrl: 'https://example.org/fridge',
      },
    ],
    connections: [
      {
        qid: 'Q9021',
        reason: 'Planck persuaded Einstein to move to Berlin.',
      },
    ],
    ...overrides,
  };
}

function sampleCheck(overrides: Partial<CheckVerdict> = {}): CheckVerdict {
  return {
    qid: 'Q937',
    locale: 'en',
    verdict: 'pass',
    checks: [{ path: 'overview', status: 'pass', note: 'Verified.' }],
    blockers: [],
    suggestions: [],
    ...overrides,
  };
}

async function runCliCapture(
  argv: string[],
  options: {
    workspace?: ProfileWorkspace;
    timingsPath?: string;
    recordTimings?: boolean;
  } = {},
) {
  const out: string[] = [];
  const err: string[] = [];
  const { exitCode } = await runProfilesCli(argv, {
    ...options,
    stdout: (line) => out.push(line),
    stderr: (line) => err.push(line),
  });
  return { exitCode, stdout: out.join('\n'), stderr: err.join('\n') };
}

test('runProfilesCli prints help and rejects unknown commands or invalid flags', async () => {
  const workspace = createProfileWorkspace({ subjects: SUBJECTS });

  const help = await runCliCapture(['--help'], { workspace });
  assert.equal(help.exitCode, 0);
  assert.match(help.stdout, /Usage:/);

  const empty = await runCliCapture([], { workspace });
  assert.equal(empty.exitCode, 0);
  assert.match(empty.stdout, /Commands:/);

  const unknown = await runCliCapture(['nope'], { workspace });
  assert.equal(unknown.exitCode, 1);
  assert.match(unknown.stderr, /Unknown command "nope"/);

  const badScope = await runCliCapture(['status', '--scope=bogus'], {
    workspace,
  });
  assert.equal(badScope.exitCode, 1);
  assert.match(badScope.stderr, /Invalid --scope/);

  const badLocale = await runCliCapture(['status', '--locale=de'], {
    workspace,
  });
  assert.equal(badLocale.exitCode, 1);
  assert.match(badLocale.stderr, /Invalid --locale/);

  const badLimit = await runCliCapture(['find-entity', 'Planck', '--limit=0'], {
    workspace,
  });
  assert.equal(badLimit.exitCode, 1);
  assert.match(badLimit.stderr, /Invalid --limit/);

  const badKind = await runCliCapture(['validate', 'Q937', '--kind=bogus'], {
    workspace,
  });
  assert.equal(badKind.exitCode, 1);
  assert.match(badKind.stderr, /Unknown --kind/);
});

test('runProfilesCli routes fetch-source and find-entity through the injected workspace', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'profiles-cli-fetch-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const longBody = 'Readable source text for CLI integration tests. '.repeat(
    20,
  );
  const mockFetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes('/fail')) {
      return new Response('Not Found', {
        status: 404,
        statusText: 'Not Found',
      });
    }
    return new Response(
      `<html><head><title>CLI Source</title></head><body><h1>Section</h1><p>${longBody}</p></body></html>`,
      { status: 200, headers: { 'content-type': 'text/html' } },
    );
  }) as unknown as typeof fetch;

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    sourcesDir: dir,
    fetchImpl: mockFetch,
  });

  // Single URL prints flat summary
  const single = await runCliCapture(
    ['fetch-source', 'https://example.org/ok', '--qid=Q937'],
    { workspace },
  );
  assert.equal(single.exitCode, 0);
  const singleJson = JSON.parse(single.stdout);
  assert.equal(singleJson.title, 'CLI Source');
  assert.equal(singleJson.cached, false);

  // Mixed batch exits 0 when at least one succeeds
  const mixed = await runCliCapture(
    ['fetch-source', 'https://example.org/ok', 'https://example.org/fail'],
    { workspace },
  );
  assert.equal(mixed.exitCode, 0);
  const mixedJson = JSON.parse(mixed.stdout);
  assert.equal(mixedJson.results.length, 2);
  assert.equal(mixedJson.results[0].ok, true);
  assert.equal(mixedJson.results[1].ok, false);

  // All-failing batch exits 1
  const allFail = await runCliCapture(
    [
      'fetch-source',
      'https://example.org/fail-1',
      'https://example.org/fail-2',
    ],
    { workspace },
  );
  assert.equal(allFail.exitCode, 1);

  // find-entity omits noMatch when all queries match, includes it when one misses
  const matched = await runCliCapture(['find-entity', 'Planck', '--limit=1'], {
    workspace,
  });
  assert.equal(matched.exitCode, 0);
  const matchedJson = JSON.parse(matched.stdout);
  assert.equal(matchedJson.Planck[0].qid, 'Q9021');
  assert.equal('noMatch' in matchedJson, false);

  const partial = await runCliCapture(
    ['find-entity', 'Einstein', 'Unknown Figure'],
    { workspace },
  );
  assert.equal(partial.exitCode, 0);
  const partialJson = JSON.parse(partial.stdout);
  assert.equal(partialJson.Einstein[0].qid, 'Q937');
  assert.deepEqual(partialJson.noMatch, ['Unknown Figure']);
});

test('runProfilesCli runs status, prepare, validate, apply-patch, promote, validate-committed, and timing end-to-end', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profiles-cli-flow-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const rawProfilesDir = path.join(root, 'raw');
  const workDir = path.join(root, '.work');
  const sourcesDir = path.join(workDir, 'sources');
  const timingsPath = path.join(workDir, 'timings.jsonl');

  const longBody =
    'Einstein historical facts and biographical details. '.repeat(20);
  const mockFetch = (async () =>
    new Response(
      `<html><head><title>Einstein</title></head><body><h1>Bio</h1><p>${longBody}</p></body></html>`,
      { status: 200, headers: { 'content-type': 'text/html' } },
    )) as unknown as typeof fetch;

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    rawProfilesDir,
    workDir,
    sourcesDir,
    fetchImpl: mockFetch,
  });

  // 1. status
  const statusRes = await runCliCapture(
    ['status', '--locale=en', '--scope=all', '--limit=1'],
    { workspace, timingsPath, recordTimings: true },
  );
  assert.equal(statusRes.exitCode, 0);
  const statusJson = JSON.parse(statusRes.stdout);
  assert.equal(statusJson.total, 1);
  assert.equal(statusJson.items[0].qid, 'Q937');
  assert.equal(statusJson.items[0].stage, 'missing');

  // 2. prepare & fetch-source
  const prepRes = await runCliCapture(['prepare', '--qids=Q937'], {
    workspace,
    timingsPath,
    recordTimings: true,
  });
  assert.equal(prepRes.exitCode, 0);
  assert.equal(JSON.parse(prepRes.stdout).prepared[0].qid, 'Q937');

  const fetchRes = await runCliCapture(
    ['fetch-source', 'https://example.org/fridge', '--qid=Q937'],
    { workspace, timingsPath, recordTimings: true },
  );
  assert.equal(fetchRes.exitCode, 0);

  // 3. validate fails with exitCode 1 on broken draft, passes with exitCode 0 when valid
  const draftPath = workFile('Q937', 'en.draft.json', workDir);
  await writeJsonFile(
    draftPath,
    sampleEnDraft({ overview: 'Invalid *italic* markup.' }),
  );
  const badVal = await runCliCapture(['validate', 'Q937', '--locale=en'], {
    workspace,
  });
  assert.equal(badVal.exitCode, 1);
  assert.equal(JSON.parse(badVal.stdout).ok, false);

  await writeJsonFile(draftPath, sampleEnDraft());
  const okVal = await runCliCapture(['validate', 'Q937', '--locale=en'], {
    workspace,
  });
  assert.equal(okVal.exitCode, 0);
  assert.equal(JSON.parse(okVal.stdout).ok, true);

  // 4. apply-patch (--polish)
  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    overview: 'Albert Einstein transformed **modern physics**.',
  });
  const patchRes = await runCliCapture(
    ['apply-patch', 'Q937', '--locale=en', '--polish'],
    { workspace },
  );
  assert.equal(patchRes.exitCode, 0);
  assert.deepEqual(JSON.parse(patchRes.stdout).patchedPaths, ['overview']);

  // 5. promote parses --<role>-model / --<role>-thinking-level into roleOverrides
  await writeJsonFile(
    workFile('Q937', 'en.check.json', workDir),
    sampleCheck(),
  );
  const promoteRes = await runCliCapture(
    [
      'promote',
      'Q937',
      '--locale=en',
      '--harness=agy',
      '--writer-model=gemini-4-neon',
      '--writer-thinking-level=high',
      '--checker-model=gemini-4-neon',
      '--checker-thinking-level=medium',
      '--polisher-model=gemini-4-helium',
      '--polisher-thinking-level=low',
    ],
    { workspace },
  );
  assert.equal(promoteRes.exitCode, 0, promoteRes.stderr);
  const promoted = JSON.parse(promoteRes.stdout);
  const stored = StoredProfileSchema.parse(
    JSON.parse(await readFile(promoted.filePath, 'utf8')),
  );
  assert.equal(stored.meta.harness, 'agy');
  assert.deepEqual(stored.meta.roles, {
    writer: { model: 'gemini-4-neon', thinkingLevel: 'high' },
    checker: { model: 'gemini-4-neon', thinkingLevel: 'medium' },
    polisher: { model: 'gemini-4-helium', thinkingLevel: 'low' },
  });

  // 6. validate-committed
  const committedRes = await runCliCapture(
    ['validate-committed', promoted.filePath],
    { workspace },
  );
  assert.equal(committedRes.exitCode, 0);
  assert.equal(JSON.parse(committedRes.stdout).ok, true);

  // 7. timing start, end, and report
  const startRes = await runCliCapture(
    [
      'timing',
      'start',
      'draft',
      '--qids=Q937',
      '--locale=en',
      '--model=gemini-4-neon',
      '--thinking-level=high',
    ],
    { workspace, timingsPath },
  );
  assert.equal(startRes.exitCode, 0);

  const endRes = await runCliCapture(
    ['timing', 'end', 'draft', '--qids=Q937', '--locale=en', '--outcome=pass'],
    { workspace, timingsPath },
  );
  assert.equal(endRes.exitCode, 0);

  const reportRes = await runCliCapture(['timing', 'report', '--qids=Q937'], {
    workspace,
    timingsPath,
  });
  assert.equal(reportRes.exitCode, 0);
  const report = JSON.parse(reportRes.stdout);
  assert.equal(report.file, timingsPath);
  assert.equal(report.commands.prepare.count, 1);
  assert.equal(report.commands['fetch-source'].count, 1);
  assert.equal(report.qids.length, 1);
});
