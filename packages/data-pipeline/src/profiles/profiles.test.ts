import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import {
  mkdtemp,
  readdir,
  readFile,
  rm,
  utimes,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import {
  type CheckVerdict,
  CheckVerdictSchema,
  CURRENT_PROMPT_VERSION,
  checkProfileFreshness,
  computeEnglishSourceHash,
  computePromptHash,
  formatDates,
  type ProfileDraft,
  type ProfileSubject,
  type StoredProfile,
  StoredProfileSchema,
  writeJsonFile,
} from '../profile-model/index.ts';
import {
  extractMarkdownHeadings,
  htmlToCleanMarkdown,
  readSourceIndex,
  resolveDraftSourcePaths,
} from './sources.ts';
import { workFile } from './store.ts';
import { validateDraft } from './validate.ts';
import { computeLocalePromptHash, createProfileWorkspace } from './workflow.ts';

const EINSTEIN: ProfileSubject = {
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
};

const SUBJECTS: ProfileSubject[] = [
  EINSTEIN,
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
  {
    qid: 'Q11452',
    lane: 'milestones',
    slug: 'general-relativity',
    name: 'general relativity',
    tagline: 'theory of gravitation',
    dateSpan: { startYear: 1915 },
    wikipediaUrl: 'https://en.wikipedia.org/wiki/General_relativity',
    fameScore: 84,
    detailLevel: 2,
    ru: { name: 'общая теория относительности' },
  },
];

function sampleEnDraft(overrides: Partial<ProfileDraft> = {}): ProfileDraft {
  return {
    qid: 'Q937',
    subjectDates: '1879–1955',
    writerModel: 'test-writer',
    writerThinkingLevel: 'high',
    overview: 'Albert Einstein reshaped **modern physics**.',
    keyMoments: [
      {
        date: '1905',
        title: 'Miracle year',
        text: 'He published **special relativity** in Bern.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Albert_Einstein#1905',
      },
      {
        date: '1915–1919',
        title: 'Eclipse confirmation',
        text: 'General relativity passed its **1919 eclipse** test.',
        sourceUrl: 'https://example.org/eclipse',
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

function sampleStoredEn(overrides: Partial<StoredProfile> = {}): StoredProfile {
  const draft = sampleEnDraft();
  return {
    overview: draft.overview,
    keyMoments: draft.keyMoments,
    interestingFacts: draft.interestingFacts,
    connections: draft.connections,
    meta: {
      qid: 'Q937',
      locale: 'en',
      subjectDates: '1879–1955',
      approvedAt: '2026-11-26T00:00:00.000Z',
    },
    ...overrides,
  };
}

function sampleCheck(overrides: Partial<CheckVerdict> = {}): CheckVerdict {
  return {
    qid: 'Q937',
    locale: 'en',
    verdict: 'pass',
    checkerModel: 'test-checker',
    checkerThinkingLevel: 'high',
    checks: [{ path: 'overview', status: 'pass', note: 'Verified.' }],
    blockers: [],
    suggestions: [],
    ...overrides,
  };
}

test('CheckVerdictSchema enforces blocker consistency for pass and revise', () => {
  assert.equal(CheckVerdictSchema.safeParse(sampleCheck()).success, true);
  assert.equal(
    CheckVerdictSchema.safeParse(
      sampleCheck({
        verdict: 'pass',
        blockers: [{ path: 'overview', issue: 'x', fix: 'y' }],
      }),
    ).success,
    false,
  );
  assert.equal(
    CheckVerdictSchema.safeParse(
      sampleCheck({ verdict: 'revise', blockers: [] }),
    ).success,
    false,
  );
});

test('computeEnglishSourceHash ignores sourceUrl edits but detects prose changes', () => {
  const base = sampleStoredEn();
  const [firstMoment, secondMoment] = base.keyMoments;
  assert.ok(firstMoment && secondMoment);
  const urlChanged = sampleStoredEn({
    keyMoments: [
      {
        ...firstMoment,
        sourceUrl: 'https://example.org/different-source',
      },
      secondMoment,
    ],
  });
  const proseChanged = sampleStoredEn({
    overview: 'Albert Einstein transformed **physics**.',
  });

  assert.equal(
    computeEnglishSourceHash(base),
    computeEnglishSourceHash(urlChanged),
  );
  assert.notEqual(
    computeEnglishSourceHash(base),
    computeEnglishSourceHash(proseChanged),
  );
});

test('workspace.findEntities matches by name, Russian name, QID, and Wikipedia URL offline', () => {
  const workspace = createProfileWorkspace({ subjects: SUBJECTS });
  const { matches, noMatch } = workspace.findEntities({
    queries: [
      'Planck',
      'Q11452',
      'Альберт Эйнштейн',
      'https://en.wikipedia.org/wiki/Max_Planck',
      'Nonexistent Person',
    ],
  });
  assert.equal(matches.Planck?.[0]?.qid, 'Q9021');
  assert.equal(matches.Q11452?.[0]?.slug, 'general-relativity');
  assert.equal(matches['Альберт Эйнштейн']?.[0]?.qid, 'Q937');
  assert.equal(
    matches['https://en.wikipedia.org/wiki/Max_Planck']?.[0]?.qid,
    'Q9021',
  );
  assert.deepEqual(noMatch, ['Nonexistent Person']);
});

test('formatDates handles BCE/CE, approximate, and ongoing spans', () => {
  assert.equal(formatDates({ startYear: 1879, endYear: 1955 }), '1879–1955');
  assert.equal(formatDates({ startYear: -550, endYear: -478 }), '551–479 BCE');
  assert.equal(formatDates({ startYear: -43, endYear: 14 }), '44 BCE–14 CE');
  assert.equal(formatDates({ startYear: 82 }), '82 CE');
  assert.equal(formatDates({ startYear: 5, endYear: 66 }), '5–66 CE');
  assert.equal(formatDates({ startYear: 400, approximate: true }), 'c. 400');
  assert.equal(formatDates({ startYear: 570, endYear: 632 }), '570–632');
  assert.equal(formatDates({ startYear: 1950, ongoing: true }), '1950–present');
});

test('htmlToCleanMarkdown strips scripts/nav and preserves headings for line indexing', () => {
  const html = `
    <html><head><title>Test Page</title></head>
    <body>
      <nav><a href="/">Skip nav</a></nav>
      <script>alert(1)</script>
      <h1>Main Title</h1>
      <p>Hello <b>world</b>.</p>
      <h2>Early life<span class="mw-editsection">[edit]</span></h2>
      <p>Born in 1879.</p>
    </body></html>
  `;
  const md = htmlToCleanMarkdown(html);
  assert.ok(!md.includes('Skip nav'));
  assert.ok(!md.includes('alert(1)'));
  assert.ok(!md.includes('[edit]'));
  assert.ok(md.includes('# Main Title'));
  assert.ok(md.includes('## Early life'));
  const headings = extractMarkdownHeadings(md);
  assert.deepEqual(
    headings.map((h) => ({ level: h.level, heading: h.heading })),
    [
      { level: 1, heading: 'Main Title' },
      { level: 2, heading: 'Early life' },
    ],
  );
});

test('htmlToCleanMarkdown strips Wikipedia absolute wiki links, infoboxes, citations, images, and table padding', () => {
  const html = `
    <html><head><title>Mary Shelley - Wikipedia</title></head>
    <body>
      <table class="infobox biography vcard">
        <tr><td><img src="https://upload.wikimedia.org/portrait.jpg" alt="Portrait" /></td></tr>
      </table>
      <p>She married <a href="https://en.wikipedia.org/wiki/Percy_Bysshe_Shelley">Percy Shelley</a><sup class="reference"><a href="#cite_note-1">[1]</a></sup> and visited <a href="/wiki/Geneva">Geneva</a>.</p>
      <table><tr><th>Year</th><th>Work</th></tr><tr><td>1818</td><td>Frankenstein       </td></tr></table>
    </body></html>
  `;
  const md = htmlToCleanMarkdown(
    html,
    'https://en.wikipedia.org/wiki/Mary_Shelley',
  );
  assert.ok(!md.includes('upload.wikimedia.org'));
  assert.ok(!md.includes('en.wikipedia.org/wiki/Percy_Bysshe_Shelley'));
  assert.ok(!md.includes('/wiki/Geneva'));
  assert.ok(!md.includes('[1]'));
  assert.ok(md.includes('She married Percy Shelley and visited Geneva.'));
  assert.ok(!/ {3,}/.test(md));
});

test('resolveDraftSourcePaths maps draft sourceUrls to cached markdown file paths', () => {
  const index = {
    'https://en.wikipedia.org/wiki/Albert_Einstein': {
      hash: 'abc123',
      file: 'abc123.md',
      requestedUrl: 'https://en.wikipedia.org/wiki/Albert_Einstein',
      finalUrl: 'https://en.wikipedia.org/wiki/Albert_Einstein',
      title: 'Albert Einstein',
      fetchedAt: '2026-11-27T00:00:00.000Z',
      lineCount: 100,
    },
  };
  const resolved = resolveDraftSourcePaths(
    sampleEnDraft(),
    index,
    '/tmp/sources',
  );
  assert.deepEqual(resolved, {
    'https://en.wikipedia.org/wiki/Albert_Einstein#1905':
      '/tmp/sources/abc123.md',
    'https://example.org/eclipse': null,
    'https://example.org/fridge': null,
  });
});

test('fetchSource caches clean markdown, indexes redirects, and rejects bot walls / PDFs', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'profiles-sources-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const longBody = 'Historical fact paragraph. '.repeat(20);
  const mockFetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes('redirect')) {
      return new Response(
        `<html><head><title>Target</title></head><body><h1>Heading</h1><p>${longBody}</p></body></html>`,
        {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        },
      );
    }
    if (url.includes('botwall')) {
      return new Response(
        `<html><head><title>Just a moment...</title></head><body><p>Verify you are human ${longBody}</p></body></html>`,
        { status: 200, headers: { 'content-type': 'text/html' } },
      );
    }
    if (url.includes('paper.pdf')) {
      return new Response('%PDF-1.7', {
        status: 200,
        headers: { 'content-type': 'application/pdf' },
      });
    }
    return new Response('Not found', { status: 404 });
  }) as unknown as typeof fetch;

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    sourcesDir: dir,
    fetchImpl: mockFetch,
  });

  const first = await workspace.fetchSource('https://example.org/redirect');
  assert.equal(first.cached, false);
  assert.equal(first.title, 'Target');
  assert.ok(first.headings.some((h) => h.heading === 'Heading'));

  const second = await workspace.fetchSource(
    'https://example.org/redirect#Heading',
  );
  assert.equal(second.cached, true);
  assert.equal(second.path, first.path);

  const index = await readSourceIndex(dir);
  assert.ok(index['https://example.org/redirect']);

  await assert.rejects(
    workspace.fetchSource('https://example.org/botwall'),
    /bot challenge/i,
  );
  await assert.rejects(
    workspace.fetchSource('https://example.org/paper.pdf'),
    /Unsupported content-type/i,
  );
});

test('fetchSource fails fast on known bot-wall hosts without fetching', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'profiles-sources-block-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  let called = false;
  const mockFetch = (async () => {
    called = true;
    return new Response('ok', { status: 200 });
  }) as unknown as typeof fetch;

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    sourcesDir: dir,
    fetchImpl: mockFetch,
  });

  await assert.rejects(
    workspace.fetchSource('https://www.britannica.com/topic/Colosseum'),
    /Blocked bot-wall host "britannica\.com"/,
  );
  assert.equal(called, false);
});

test('fetchSources batches URLs and isolates per-URL failures without aborting', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'profiles-sources-batch-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const longBody = 'Batch fetched historical source content. '.repeat(20);
  const mockFetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes('/forbidden')) {
      return new Response('Forbidden', {
        status: 403,
        statusText: 'Forbidden',
      });
    }
    return new Response(
      `<html><head><title>Valid Source</title></head><body><h1>Valid</h1><p>${longBody}</p></body></html>`,
      {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      },
    );
  }) as unknown as typeof fetch;

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    sourcesDir: dir,
    fetchImpl: mockFetch,
  });

  const results = await workspace.fetchSources([
    'https://example.org/valid',
    'https://www.britannica.com/topic/Colosseum',
    'https://example.org/forbidden',
  ]);

  assert.equal(results.length, 3);
  assert.equal(results[0]?.ok, true);
  if (results[0]?.ok) {
    assert.equal(results[0].title, 'Valid Source');
  }
  assert.equal(results[1]?.ok, false);
  if (results[1] && !results[1].ok) {
    assert.match(results[1].error, /Blocked bot-wall host "britannica\.com"/);
  }
  assert.equal(results[2]?.ok, false);
  if (results[2] && !results[2].ok) {
    assert.match(results[2].error, /HTTP 403/);
  }
});

test('fetchSource preserves all entries under concurrent overlapping fetches', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'profiles-sources-conc-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const longBody = 'Concurrent historical source content. '.repeat(20);
  const urls = [
    { url: 'https://example.org/slow-first', delayMs: 80 },
    { url: 'https://example.org/fast-second', delayMs: 10 },
    { url: 'https://example.org/medium-a', delayMs: 40 },
    { url: 'https://example.org/medium-b', delayMs: 40 },
    { url: 'https://example.org/fast-third', delayMs: 15 },
    { url: 'https://example.org/slow-last', delayMs: 70 },
  ];
  const delays = new Map(urls.map((u) => [u.url, u.delayMs]));

  const mockFetch = (async (input: string | URL | Request) => {
    const url = String(input);
    const delayMs = delays.get(url) ?? 0;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return new Response(
      `<html><head><title>${url}</title></head><body><h1>${url}</h1><p>${longBody}</p></body></html>`,
      {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      },
    );
  }) as unknown as typeof fetch;

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    sourcesDir: dir,
    fetchImpl: mockFetch,
  });

  await Promise.all(urls.map(({ url }) => workspace.fetchSource(url)));

  const index = await readSourceIndex(dir);
  for (const { url } of urls) {
    assert.ok(index[url], `missing index entry for ${url}`);
  }
  const files = await readdir(dir);
  assert.ok(
    !files.some((name) => name.endsWith('.lock') || name.endsWith('.tmp')),
    `unexpected leftover lock/temp files: ${files.join(', ')}`,
  );
});

test('fetchSource preserves all entries across concurrent processes', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'profiles-sources-proc-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const execFileAsync = promisify(execFile);
  const workflowModuleUrl = pathToFileURL(
    path.join(path.dirname(fileURLToPath(import.meta.url)), 'workflow.ts'),
  ).href;

  const urls = [
    'https://example.org/proc-1',
    'https://example.org/proc-2',
    'https://example.org/proc-3',
    'https://example.org/proc-4',
  ];

  const script = `
    import { createProfileWorkspace } from ${JSON.stringify(workflowModuleUrl)};
    const [url, dir] = process.argv.slice(1);
    const body = 'Cross-process historical source content. '.repeat(20);
    const mockFetch = async () => new Response(
      '<html><head><title>' + url + '</title></head><body><p>' + body + '</p></body></html>',
      { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } },
    );
    const ws = createProfileWorkspace({ subjects: [], sourcesDir: dir, fetchImpl: mockFetch });
    await ws.fetchSource(url);
  `;

  await Promise.all(
    urls.map((url) =>
      execFileAsync(process.execPath, [
        '--input-type=module',
        '-e',
        script,
        url,
        dir,
      ]),
    ),
  );

  const index = await readSourceIndex(dir);
  for (const url of urls) {
    assert.ok(index[url], `missing cross-process index entry for ${url}`);
  }
  const files = await readdir(dir);
  assert.ok(
    !files.some((name) => name.endsWith('.lock') || name.endsWith('.tmp')),
    `unexpected leftover lock/temp files: ${files.join(', ')}`,
  );
});

test('fetchSource recovers from a stale index lock file', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'profiles-sources-stale-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const lockPath = path.join(dir, 'index.json.lock');
  await writeFile(lockPath, '{"pid":999999}\n', 'utf8');
  const staleTime = new Date(Date.now() - 60_000);
  await utimes(lockPath, staleTime, staleTime);

  const longBody = 'Stale lock recovery source content. '.repeat(20);
  const mockFetch = (async () =>
    new Response(
      `<html><head><title>Recovered</title></head><body><p>${longBody}</p></body></html>`,
      {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      },
    )) as unknown as typeof fetch;

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    sourcesDir: dir,
    fetchImpl: mockFetch,
  });

  await workspace.fetchSource('https://example.org/recovered');

  const index = await readSourceIndex(dir);
  assert.ok(index['https://example.org/recovered']);
  const files = await readdir(dir);
  assert.ok(!files.includes('index.json.lock'));
});

test('workspace.validate checks English cached URLs, dates, markup, and Connections', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profiles-validate-en-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const workDir = path.join(root, '.work');
  const sourcesDir = path.join(workDir, 'sources');
  const longBody = 'Einstein historical source content. '.repeat(20);
  const mockFetch = (async () =>
    new Response(
      `<html><head><title>Source</title></head><body><p>${longBody}</p></body></html>`,
      { status: 200, headers: { 'content-type': 'text/html' } },
    )) as unknown as typeof fetch;

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    rawProfilesDir: path.join(root, 'raw'),
    workDir,
    sourcesDir,
    fetchImpl: mockFetch,
  });

  await workspace.fetchSource('https://en.wikipedia.org/wiki/Albert_Einstein');
  await workspace.fetchSource('https://example.org/eclipse');
  await workspace.fetchSource('https://example.org/fridge');

  const draftPath = workFile('Q937', 'en.draft.json', workDir);
  await writeJsonFile(draftPath, sampleEnDraft());
  const valid = await workspace.validate({
    qid: 'Q937',
    locale: 'en',
    kind: 'draft',
  });
  assert.equal(valid.ok, true);

  await writeJsonFile(
    draftPath,
    sampleEnDraft({
      overview: 'Unpaired **bold',
      keyMoments: [
        {
          date: '1950–1910',
          title: 'Bad range',
          text: 'Text',
          sourceUrl: 'https://uncached.example/page',
        },
      ],
      connections: [
        { qid: 'Q937', reason: 'Self.' },
        { qid: 'Q999999', reason: 'Missing.' },
      ],
    }),
  );
  const invalid = await workspace.validate({
    qid: 'Q937',
    locale: 'en',
    kind: 'draft',
  });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.issues.some((i) => i.includes('unpaired "**"')));
  assert.ok(invalid.issues.some((i) => i.includes('reversed year range')));
  assert.ok(invalid.issues.some((i) => i.includes('not been fetched')));
  assert.ok(
    invalid.issues.some((i) => i.includes('connect subject to itself')),
  );
  assert.ok(invalid.issues.some((i) => i.includes('Q999999')));
});

test('workspace.validate checks Russian alignment, bold, Cyrillic, and Roman numerals', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profiles-validate-ru-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const rawProfilesDir = path.join(root, 'raw');
  const workDir = path.join(root, '.work');

  const en = sampleStoredEn({
    overview: 'A **19th**-century pioneer.',
  });
  const sourceHash = computeEnglishSourceHash(en);
  await writeJsonFile(
    path.join(rawProfilesDir, 'people', 'Q937-albert-einstein.en.json'),
    en,
  );

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    rawProfilesDir,
    workDir,
  });

  const ruDraftPath = workFile('Q937', 'ru.draft.json', workDir);
  await writeJsonFile(ruDraftPath, {
    qid: 'Q937',
    subjectDates: '1879–1955',
    sourceHash,
    overview: 'Новатор **XIX** века.',
    keyMoments: [
      {
        date: '1905',
        title: 'Год чудес',
        text: 'Он опубликовал **специальную теорию относительности** в Берне.',
        sourceUrl: en.keyMoments[0]?.sourceUrl,
      },
      {
        date: '1915–1919',
        title: 'Затмение',
        text: 'Общая теория прошла проверку во время **затмения 1919 года**.',
        sourceUrl: en.keyMoments[1]?.sourceUrl,
      },
    ],
    interestingFacts: [
      {
        text: 'В **1930** году он запатентовал холодильник с Лео Силардом.',
        isLegend: false,
        sourceUrl: en.interestingFacts[0]?.sourceUrl,
      },
    ],
    connections: [
      { qid: 'Q9021', reason: 'Планк убедил Эйнштейна переехать в Берлин.' },
    ],
  });
  const ruOk = await workspace.validate({
    qid: 'Q937',
    locale: 'ru',
    kind: 'draft',
  });
  assert.equal(ruOk.ok, true, ruOk.issues.join('; '));

  await writeJsonFile(ruDraftPath, {
    qid: 'Q937',
    subjectDates: '1879–1955',
    sourceHash: 'wrong-hash',
    overview: 'Still in English without bold.',
    keyMoments: [],
    interestingFacts: [],
    connections: [],
  });
  const ruBad = await workspace.validate({
    qid: 'Q937',
    locale: 'ru',
    kind: 'draft',
  });
  assert.equal(ruBad.ok, false);
});

test('workspace.applyPatch enforces blocker paths and preserves untouched passages verbatim', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profiles-patch-revise-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const workDir = path.join(root, '.work');
  const sourcesDir = path.join(workDir, 'sources');
  const longBody = 'Einstein historical source content. '.repeat(20);
  const mockFetch = (async () =>
    new Response(
      `<html><head><title>Source</title></head><body><p>${longBody}</p></body></html>`,
      { status: 200, headers: { 'content-type': 'text/html' } },
    )) as unknown as typeof fetch;

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    rawProfilesDir: path.join(root, 'raw'),
    workDir,
    sourcesDir,
    fetchImpl: mockFetch,
  });

  await workspace.fetchSource('https://en.wikipedia.org/wiki/Albert_Einstein');
  await workspace.fetchSource('https://example.org/eclipse');
  await workspace.fetchSource('https://example.org/fridge');

  const draft = sampleEnDraft();
  const draftPath = workFile('Q937', 'en.draft.json', workDir);
  await writeJsonFile(draftPath, draft);
  await writeJsonFile(
    workFile('Q937', 'en.check.json', workDir),
    sampleCheck({
      verdict: 'revise',
      blockers: [
        {
          path: 'interestingFacts.0.text',
          issue: 'Check refrigerator claim.',
          fix: 'Drop or clarify.',
        },
      ],
    }),
  );

  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    overview: 'Changed overview sneakily.',
  });
  await assert.rejects(
    workspace.applyPatch({ qid: 'Q937', locale: 'en' }),
    /unflagged path\(s\): overview/,
  );

  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    interestingFacts: { '0': null },
  });
  const result = await workspace.applyPatch({ qid: 'Q937', locale: 'en' });
  assert.equal(result.ok, true);
  assert.deepEqual(result.patchedPaths, ['interestingFacts.0']);
  const merged = JSON.parse(await readFile(draftPath, 'utf8'));
  assert.equal(merged.overview, draft.overview);
  assert.deepEqual(merged.keyMoments, draft.keyMoments);
  assert.deepEqual(merged.interestingFacts, []);
});

test('status tracks revision verdicts and gives rechecks precedence', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profiles-status-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const workDir = path.join(root, '.work');
  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    rawProfilesDir: path.join(root, 'raw'),
    workDir,
  });
  const options = { locale: 'en' as const, qids: ['Q937'] };
  await writeJsonFile(
    workFile('Q937', 'en.draft.json', workDir),
    sampleEnDraft(),
  );
  await writeJsonFile(
    workFile('Q937', 'en.check.json', workDir),
    sampleCheck({
      verdict: 'revise',
      blockers: [
        { path: 'overview', issue: 'Incorrect claim', fix: 'Correct it' },
      ],
    }),
  );
  assert.equal(
    (await workspace.status(options)).items[0]?.stage,
    'needs-review',
  );
  await writeJsonFile(
    workFile('Q937', 'en.recheck.json', workDir),
    sampleCheck(),
  );
  assert.equal((await workspace.status(options)).items[0]?.stage, 'missing');
});

test('prepare, promote, and status work end-to-end across EN and RU', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profiles-flow-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const rawProfilesDir = path.join(root, 'raw');
  const workDir = path.join(root, '.work');
  const sourcesDir = path.join(workDir, 'sources');

  const longPage =
    'Einstein biography details and historical milestones. '.repeat(15);
  const mockFetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes('wikidata.org')) {
      return new Response(
        JSON.stringify({
          entities: {
            Q937: { sitelinks: { ruwiki: { title: 'Эйнштейн, Альберт' } } },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response(
      `<html><head><title>Page</title></head><body><h1>Section</h1><p>${longPage}</p></body></html>`,
      { status: 200, headers: { 'content-type': 'text/html' } },
    );
  }) as unknown as typeof fetch;

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    rawProfilesDir,
    workDir,
    sourcesDir,
    fetchImpl: mockFetch,
  });

  // 1. Prepare EN
  const enPrepared = await workspace.prepare({
    qids: ['Q937'],
    locale: 'en',
  });
  assert.equal(enPrepared.length, 1);
  assert.ok(enPrepared[0]?.wikipediaPath);

  // Cache additional cited sources used by sampleEnDraft
  await workspace.fetchSource('https://example.org/eclipse');
  await workspace.fetchSource('https://example.org/fridge');

  // 2. Write EN draft & escalated check -> status shows needs-review
  await writeJsonFile(
    workFile('Q937', 'en.draft.json', workDir),
    sampleEnDraft(),
  );
  await writeJsonFile(
    workFile('Q937', 'en.check.json', workDir),
    sampleCheck({
      verdict: 'escalate',
      blockers: [{ path: 'overview', issue: 'Disputed', fix: 'Human review' }],
    }),
  );

  const needsReviewStatus = await workspace.status({
    locale: 'en',
    qids: ['Q937'],
  });
  assert.equal(needsReviewStatus.items[0]?.stage, 'needs-review');

  // Cannot promote without --human-approved while escalated
  await assert.rejects(
    workspace.promote({ qid: 'Q937', locale: 'en' }),
    /latest verdict is "escalate"/,
  );

  // Pass check and promote
  await writeJsonFile(
    workFile('Q937', 'en.check.json', workDir),
    sampleCheck(),
  );
  const promoted = await workspace.promote({
    qid: 'Q937',
    locale: 'en',
    roleOverrides: {
      writer: { model: 'gpt-6.2-astra' },
      checker: { model: 'gpt-6.2-astra' },
    },
    harness: 'codex',
  });
  const storedRaw = JSON.parse(await readFile(promoted.filePath, 'utf8'));
  const stored = StoredProfileSchema.parse(storedRaw);
  assert.equal(stored.meta.qid, 'Q937');
  assert.equal(stored.meta.subjectDates, '1879–1955');
  assert.deepEqual(stored.meta.roles, {
    writer: { model: 'gpt-6.2-astra', thinkingLevel: 'high' },
    checker: { model: 'gpt-6.2-astra', thinkingLevel: 'high' },
  });
  assert.equal('writerModel' in storedRaw.meta, false);
  assert.equal('checkerModel' in storedRaw.meta, false);
  assert.equal(stored.meta.harness, 'codex');
  assert.equal(stored.meta.promptVersion, CURRENT_PROMPT_VERSION);
  assert.equal(stored.meta.promptHash, await computeLocalePromptHash('en'));
  assert.equal(stored.meta.approval, 'checker');
  assert.equal(stored.meta.revised, false);

  // Overwrite guard without --force
  await assert.rejects(
    workspace.promote({ qid: 'Q937', locale: 'en' }),
    /Pass --force to overwrite/,
  );

  // 3. Prepare RU fetches Russian Wikipedia + includes connectionNamesRu
  const ruPrepared = await workspace.prepare({
    qids: ['Q937'],
    locale: 'ru',
  });
  const ruFirst = ruPrepared[0];
  assert.ok(ruFirst?.wikipediaPath);
  const ruBrief = JSON.parse(await readFile(ruFirst.briefPath, 'utf8'));
  assert.equal(ruBrief.connectionNamesRu.Q9021, 'Макс Планк');
  assert.equal(ruBrief.sourceHash, computeEnglishSourceHash(stored));

  // 4. Validate check through workspace
  assert.equal(
    (await workspace.validate({ qid: 'Q937', locale: 'en', kind: 'check' })).ok,
    true,
  );
});

test('computePromptHash normalizes line endings and tracks prompt edits', () => {
  assert.equal(
    computePromptHash(['line1\r\nline2', 'checker\r\n']),
    computePromptHash(['line1\nline2', 'checker\n']),
  );
  assert.notEqual(
    computePromptHash(['writer v1', 'checker v1']),
    computePromptHash(['writer v2', 'checker v1']),
  );
});

test('promoteProfile requires model provenance and records revised/human approval metadata', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profiles-meta-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const rawProfilesDir = path.join(root, 'raw');
  const workDir = path.join(root, '.work');
  const sourcesDir = path.join(workDir, 'sources');

  const longPage =
    'Einstein biography details and historical milestones. '.repeat(15);
  const mockFetch = (async () =>
    new Response(
      `<html><head><title>Page</title></head><body><h1>Section</h1><p>${longPage}</p></body></html>`,
      { status: 200, headers: { 'content-type': 'text/html' } },
    )) as unknown as typeof fetch;

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    rawProfilesDir,
    workDir,
    sourcesDir,
    fetchImpl: mockFetch,
  });

  await workspace.fetchSource('https://en.wikipedia.org/wiki/Albert_Einstein');
  await workspace.fetchSource('https://example.org/eclipse');
  await workspace.fetchSource('https://example.org/fridge');

  const draftWithoutModel = sampleEnDraft();
  delete draftWithoutModel.writerModel;
  delete draftWithoutModel.writerThinkingLevel;
  await writeJsonFile(
    workFile('Q937', 'en.draft.json', workDir),
    draftWithoutModel,
  );
  const checkWithoutModel = sampleCheck();
  delete checkWithoutModel.checkerModel;
  delete checkWithoutModel.checkerThinkingLevel;
  await writeJsonFile(
    workFile('Q937', 'en.check.json', workDir),
    checkWithoutModel,
  );

  await assert.rejects(
    workspace.promote({ qid: 'Q937', locale: 'en' }),
    /Missing writerModel/,
  );

  await assert.rejects(
    workspace.promote({
      qid: 'Q937',
      locale: 'en',
      roleOverrides: { writer: { model: 'gpt-6.2-astra' } },
    }),
    /Missing writerThinkingLevel/,
  );

  await assert.rejects(
    workspace.promote({
      qid: 'Q937',
      locale: 'en',
      roleOverrides: {
        writer: { model: 'gpt-6.2-astra', thinkingLevel: 'high' },
      },
    }),
    /Missing checkerModel/,
  );

  await assert.rejects(
    workspace.promote({
      qid: 'Q937',
      locale: 'en',
      roleOverrides: {
        writer: { model: 'gpt-6.2-astra', thinkingLevel: 'high' },
        checker: { model: 'claude-opus-4-6' },
      },
    }),
    /Missing checkerThinkingLevel/,
  );

  await assert.rejects(
    workspace.promote({
      qid: 'Q937',
      locale: 'en',
      roleOverrides: {
        writer: { model: 'gpt-6.2-astra', thinkingLevel: 'high' },
        checker: { model: 'pro', thinkingLevel: 'medium' },
      },
    }),
    /Invalid checkerModel "pro"/,
  );

  // Patch present + recheck pass requires revisor & rechecker provenance and preserves initial checker
  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    overview: 'Updated **overview**.',
  });
  await writeJsonFile(
    workFile('Q937', 'en.recheck.json', workDir),
    sampleCheck({
      checkerModel: 'recheck-self-report',
      checkerThinkingLevel: 'low',
    }),
  );

  await assert.rejects(
    workspace.promote({
      qid: 'Q937',
      locale: 'en',
      roleOverrides: {
        writer: { model: 'gpt-6.2-astra', thinkingLevel: 'high' },
        checker: { model: 'claude-opus-4-6', thinkingLevel: 'medium' },
      },
    }),
    /Missing revisorModel/,
  );

  await assert.rejects(
    workspace.promote({
      qid: 'Q937',
      locale: 'en',
      roleOverrides: {
        writer: { model: 'gpt-6.2-astra', thinkingLevel: 'high' },
        checker: { model: 'claude-opus-4-6', thinkingLevel: 'medium' },
        revisor: { model: 'opus', thinkingLevel: 'high' },
      },
    }),
    /Invalid revisorModel "opus"/,
  );

  const promotedRevised = await workspace.promote({
    qid: 'Q937',
    locale: 'en',
    roleOverrides: {
      writer: { model: 'gpt-6.2-astra', thinkingLevel: 'high' },
      checker: { model: 'claude-opus-4-6', thinkingLevel: 'medium' },
      revisor: { model: 'gpt-6.2-sol', thinkingLevel: 'high' },
      rechecker: { model: 'gemini-4-neon', thinkingLevel: 'high' },
    },
    harness: 'claude',
  });
  const storedRevised = StoredProfileSchema.parse(
    JSON.parse(await readFile(promotedRevised.filePath, 'utf8')),
  );
  assert.deepEqual(storedRevised.meta.roles, {
    writer: { model: 'gpt-6.2-astra', thinkingLevel: 'high' },
    checker: { model: 'claude-opus-4-6', thinkingLevel: 'medium' },
    revisor: { model: 'gpt-6.2-sol', thinkingLevel: 'high' },
    rechecker: { model: 'gemini-4-neon', thinkingLevel: 'high' },
  });
  assert.equal(storedRevised.meta.harness, 'claude');
  assert.equal(storedRevised.meta.approval, 'checker');
  assert.equal(storedRevised.meta.revised, true);

  // Draft, initial check, patch, and recheck self-reported models/thinking levels are read when CLI overrides are omitted
  await writeJsonFile(
    workFile('Q937', 'en.draft.json', workDir),
    sampleEnDraft({
      writerModel: 'draft-writer-model',
      writerThinkingLevel: 'xhigh',
    }),
  );
  await writeJsonFile(
    workFile('Q937', 'en.check.json', workDir),
    sampleCheck({
      verdict: 'revise',
      checkerModel: 'initial-checker-model',
      checkerThinkingLevel: 'high',
      blockers: [{ path: 'overview', issue: 'Fix', fix: 'Fix' }],
    }),
  );
  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    revisorModel: 'patch-revisor-model',
    revisorThinkingLevel: 'medium',
    overview: 'Updated **overview**.',
  });
  const promotedFromFiles = await workspace.promote({
    qid: 'Q937',
    locale: 'en',
    force: true,
  });
  const storedFromFiles = StoredProfileSchema.parse(
    JSON.parse(await readFile(promotedFromFiles.filePath, 'utf8')),
  );
  assert.deepEqual(storedFromFiles.meta.roles, {
    writer: { model: 'draft-writer-model', thinkingLevel: 'xhigh' },
    checker: { model: 'initial-checker-model', thinkingLevel: 'high' },
    revisor: { model: 'patch-revisor-model', thinkingLevel: 'medium' },
    rechecker: { model: 'recheck-self-report', thinkingLevel: 'low' },
  });

  // Human-approved promote allows omitting checker/revisor/rechecker and records approval: "human"
  const promotedHuman = await workspace.promote({
    qid: 'Q937',
    locale: 'en',
    force: true,
    humanApproved: true,
    roleOverrides: { writer: { model: 'gpt-6.2-astra' } },
  });
  const storedHuman = StoredProfileSchema.parse(
    JSON.parse(await readFile(promotedHuman.filePath, 'utf8')),
  );
  assert.equal(storedHuman.meta.approval, 'human');
  assert.deepEqual(storedHuman.meta.roles, {
    writer: { model: 'gpt-6.2-astra', thinkingLevel: 'xhigh' },
  });
  assert.equal(storedHuman.meta.revised, true);

  // Locale-mismatched roles are rejected by StoredProfileSchema
  assert.throws(() =>
    StoredProfileSchema.parse({
      ...storedHuman,
      meta: {
        ...storedHuman.meta,
        roles: {
          translator: { model: 'gpt-6.2-astra', thinkingLevel: 'medium' },
        },
      },
    }),
  );
});

test('htmlToCleanMarkdown strips Wikipedia boilerplate, internal links, and reference tails', () => {
  const html = `
    <html><head><title>Albert Einstein - Wikipedia</title></head>
    <body>
      <div class="vector-header">Header chrome</div>
      <div class="hatnote">For other uses, see Einstein.</div>
      <h1>Albert Einstein</h1>
      <p>Born in <a href="/wiki/Germany">Germany</a>, a <a href="https://example.org/bio">physicist</a><sup class="reference"><a href="#cite_note-1">[1]</a></sup>.</p>
      <ul><li>Annus Mirabilis papers</li><li>General relativity</li></ul>
      <img src="//upload.wikimedia.org/einstein.jpg" alt="Portrait" />
      <h2>Career<span class="mw-editsection">[edit]</span></h2>
      <p>Developed <a href="/wiki/Relativity">relativity</a>.</p>
      <div class="navbox">Huge navbox table</div>
      <h2>References</h2>
      <div class="reflist"><ol><li>Footnote 1</li></ol></div>
      <h2>External links</h2>
      <p>External list</p>
    </body></html>
  `;

  const wikiMd = htmlToCleanMarkdown(
    html,
    'https://en.wikipedia.org/wiki/Albert_Einstein',
  );
  assert.ok(!wikiMd.includes('Header chrome'));
  assert.ok(!wikiMd.includes('For other uses'));
  assert.ok(!wikiMd.includes('/wiki/Germany'));
  assert.ok(!wikiMd.includes('/wiki/Relativity'));
  assert.ok(!wikiMd.includes('[1]'));
  assert.ok(!wikiMd.includes('upload.wikimedia.org'));
  assert.ok(!wikiMd.includes('Huge navbox table'));
  assert.ok(!wikiMd.includes('## References'));
  assert.ok(!wikiMd.includes('Footnote 1'));
  assert.ok(!wikiMd.includes('External list'));
  assert.ok(
    wikiMd.includes('Born in Germany, a [physicist](https://example.org/bio).'),
  );
  assert.ok(wikiMd.includes('* Annus Mirabilis papers'));
  assert.ok(wikiMd.includes('Developed relativity.'));

  // Non-Wikipedia pages preserve links and sections verbatim.
  const otherMd = htmlToCleanMarkdown(html, 'https://example.org/article');
  assert.ok(otherMd.includes('[Germany](/wiki/Germany)'));
  assert.ok(otherMd.includes('## References'));
});

test('workspace.applyPatch polish mode applies without check verdict and forbids drops', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profiles-patch-polish-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const workDir = path.join(root, '.work');
  const sourcesDir = path.join(workDir, 'sources');
  const longBody = 'Einstein historical source content. '.repeat(20);
  const mockFetch = (async () =>
    new Response(
      `<html><head><title>Source</title></head><body><p>${longBody}</p></body></html>`,
      { status: 200, headers: { 'content-type': 'text/html' } },
    )) as unknown as typeof fetch;

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    rawProfilesDir: path.join(root, 'raw'),
    workDir,
    sourcesDir,
    fetchImpl: mockFetch,
  });

  await workspace.fetchSource('https://en.wikipedia.org/wiki/Albert_Einstein');
  await workspace.fetchSource('https://example.org/eclipse');
  await workspace.fetchSource('https://example.org/fridge');

  const draft = sampleEnDraft();
  const draftPath = workFile('Q937', 'en.draft.json', workDir);
  await writeJsonFile(draftPath, draft);
  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    overview: 'Polished **overview**.',
    connections: { '0': { qid: 'Q9021', reason: 'Polished reason.' } },
  });
  const result = await workspace.applyPatch({
    qid: 'Q937',
    locale: 'en',
    polish: true,
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.patchedPaths, ['connections.0', 'overview']);
  const merged = JSON.parse(await readFile(draftPath, 'utf8'));
  assert.equal(merged.overview, 'Polished **overview**.');
  assert.equal(merged.connections[0]?.reason, 'Polished reason.');
  assert.deepEqual(merged.keyMoments, draft.keyMoments);
  assert.deepEqual(merged.interestingFacts, draft.interestingFacts);

  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    interestingFacts: { '0': null },
  });
  await assert.rejects(
    workspace.applyPatch({ qid: 'Q937', locale: 'en', polish: true }),
    /cannot drop array item: interestingFacts\.0/,
  );
});

test('promoteProfile allows direct polish pass without recheck in both locales', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profiles-ru-polish-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const rawProfilesDir = path.join(root, 'raw');
  const workDir = path.join(root, '.work');
  const sourcesDir = path.join(workDir, 'sources');
  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    rawProfilesDir,
    workDir,
    sourcesDir,
  });

  const en = sampleStoredEn();
  const sourceHash = computeEnglishSourceHash(en);
  await writeJsonFile(
    path.join(rawProfilesDir, 'people', 'Q937-albert-einstein.en.json'),
    en,
  );

  // Russian draft + polish patch + passing ru.check.json (no ru.recheck.json) -> promotes with revised: true
  const ruDraft: ProfileDraft = {
    qid: 'Q937',
    subjectDates: '1879–1955',
    sourceHash,
    writerModel: 'test-translator',
    writerThinkingLevel: 'medium',
    overview: 'Альберт Эйнштейн изменил **современную физику**.',
    keyMoments: [
      {
        date: '1905',
        title: 'Год чудес',
        text: 'Он опубликовал **специальную теорию относительности** в Берне.',
        sourceUrl: en.keyMoments[0]?.sourceUrl,
      },
      {
        date: '1915–1919',
        title: 'Подтверждение затмением',
        text: 'Общая теория прошла проверку во время **затмения 1919 года**.',
        sourceUrl: en.keyMoments[1]?.sourceUrl,
      },
    ],
    interestingFacts: [
      {
        text: 'В **1930** году он запатентовал холодильник с Лео Силардом.',
        isLegend: false,
        sourceUrl: en.interestingFacts[0]?.sourceUrl,
      },
    ],
    connections: [
      { qid: 'Q9021', reason: 'Планк убедил Эйнштейна переехать в Берлин.' },
    ],
  };
  await writeJsonFile(workFile('Q937', 'ru.draft.json', workDir), ruDraft);
  await writeJsonFile(workFile('Q937', 'ru.patch.json', workDir), {
    overview: 'Альберт Эйнштейн преобразил **современную физику**.',
  });

  // If ru.check.json is `revise` (factual blocker), promote still requires ru.recheck.json
  await writeJsonFile(
    workFile('Q937', 'ru.check.json', workDir),
    sampleCheck({
      locale: 'ru',
      verdict: 'revise',
      blockers: [{ path: 'overview', issue: 'Wrong fact', fix: 'Fix fact' }],
    }),
  );
  await assert.rejects(
    workspace.promote({ qid: 'Q937', locale: 'ru' }),
    /Missing checker verdict: ru\.recheck\.json/,
  );

  // Passing ru.check.json after direct --polish promotes without ru.recheck.json
  await writeJsonFile(
    workFile('Q937', 'ru.check.json', workDir),
    sampleCheck({
      locale: 'ru',
      verdict: 'pass',
      checkerModel: 'ru-checker',
      checkerThinkingLevel: 'medium',
    }),
  );
  const promotedRu = await workspace.promote({ qid: 'Q937', locale: 'ru' });
  const storedRu = StoredProfileSchema.parse(
    JSON.parse(await readFile(promotedRu.filePath, 'utf8')),
  );
  assert.equal(storedRu.meta.revised, true);
  assert.deepEqual(storedRu.meta.roles, {
    translator: { model: 'test-translator', thinkingLevel: 'medium' },
    checker: { model: 'ru-checker', thinkingLevel: 'medium' },
    polisher: { model: 'ru-checker', thinkingLevel: 'medium' },
  });

  // Russian revise + recheck records distinct translator, checker, revisor, and rechecker roles
  await writeJsonFile(
    workFile('Q937', 'ru.check.json', workDir),
    sampleCheck({
      locale: 'ru',
      verdict: 'revise',
      checkerModel: 'ru-initial-checker',
      checkerThinkingLevel: 'medium',
      blockers: [{ path: 'overview', issue: 'Wrong fact', fix: 'Fix fact' }],
    }),
  );
  await writeJsonFile(workFile('Q937', 'ru.patch.json', workDir), {
    revisorModel: 'ru-revisor',
    revisorThinkingLevel: 'high',
    overview: 'Альберт Эйнштейн преобразил **современную физику**.',
  });
  await writeJsonFile(
    workFile('Q937', 'ru.recheck.json', workDir),
    sampleCheck({
      locale: 'ru',
      verdict: 'pass',
      checkerModel: 'ru-rechecker',
      checkerThinkingLevel: 'high',
    }),
  );
  const promotedRuRevised = await workspace.promote({
    qid: 'Q937',
    locale: 'ru',
    force: true,
  });
  const storedRuRevised = StoredProfileSchema.parse(
    JSON.parse(await readFile(promotedRuRevised.filePath, 'utf8')),
  );
  assert.deepEqual(storedRuRevised.meta.roles, {
    translator: { model: 'test-translator', thinkingLevel: 'medium' },
    checker: { model: 'ru-initial-checker', thinkingLevel: 'medium' },
    revisor: { model: 'ru-revisor', thinkingLevel: 'high' },
    rechecker: { model: 'ru-rechecker', thinkingLevel: 'high' },
  });

  // English with patch + revise en.check.json (no en.recheck.json) MUST still be rejected
  const longPage = 'Einstein historical text paragraph. '.repeat(15);
  const mockFetch = (async () =>
    new Response(
      `<html><head><title>Page</title></head><body><h1>Section</h1><p>${longPage}</p></body></html>`,
      { status: 200, headers: { 'content-type': 'text/html' } },
    )) as unknown as typeof fetch;
  await workspace.fetchSource('https://en.wikipedia.org/wiki/Albert_Einstein', {
    fetchImpl: mockFetch,
  });
  await workspace.fetchSource('https://example.org/eclipse', {
    fetchImpl: mockFetch,
  });
  await workspace.fetchSource('https://example.org/fridge', {
    fetchImpl: mockFetch,
  });
  await writeJsonFile(
    workFile('Q937', 'en.draft.json', workDir),
    sampleEnDraft(),
  );
  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    overview: 'Updated **overview**.',
  });
  await writeJsonFile(
    workFile('Q937', 'en.check.json', workDir),
    sampleCheck({
      locale: 'en',
      verdict: 'revise',
      blockers: [{ path: 'overview', issue: 'Wrong fact', fix: 'Fix fact' }],
    }),
  );
  await assert.rejects(
    workspace.promote({ qid: 'Q937', locale: 'en', force: true }),
    /Missing checker verdict: en\.recheck\.json/,
  );

  // English with polish patch + passing en.check.json promotes with polisher defaulting to checker
  await writeJsonFile(
    workFile('Q937', 'en.check.json', workDir),
    sampleCheck({
      locale: 'en',
      verdict: 'pass',
      checkerModel: 'en-checker',
      checkerThinkingLevel: 'high',
    }),
  );
  const promotedEn = await workspace.promote({
    qid: 'Q937',
    locale: 'en',
    force: true,
  });
  const storedEn = StoredProfileSchema.parse(
    JSON.parse(await readFile(promotedEn.filePath, 'utf8')),
  );
  assert.equal(storedEn.meta.revised, true);
  assert.deepEqual(storedEn.meta.roles?.checker, {
    model: 'en-checker',
    thinkingLevel: 'high',
  });
  assert.deepEqual(storedEn.meta.roles?.polisher, {
    model: 'en-checker',
    thinkingLevel: 'high',
  });
  assert.equal(storedEn.meta.roles?.revisor, undefined);
});

test('workspace.validate covers patch, check, recheck, draft, and lazy subjects loading', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profiles-validate-ws-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const rawProfilesDir = path.join(root, 'raw');
  const workDir = path.join(root, '.work');
  const sourcesDir = path.join(workDir, 'sources');

  let subjectsCalls = 0;
  const workspace = createProfileWorkspace({
    subjects: () => {
      subjectsCalls += 1;
      return SUBJECTS;
    },
    rawProfilesDir,
    workDir,
    sourcesDir,
  });

  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    overview: 'Updated **overview**.',
  });
  await writeJsonFile(
    workFile('Q937', 'en.check.json', workDir),
    sampleCheck(),
  );
  await writeJsonFile(
    workFile('Q937', 'en.recheck.json', workDir),
    sampleCheck(),
  );

  const patchRes = await workspace.validate({
    qid: 'Q937',
    locale: 'en',
    kind: 'patch',
  });
  assert.equal(patchRes.ok, true);
  const checkRes = await workspace.validate({
    qid: 'Q937',
    locale: 'en',
    kind: 'check',
  });
  assert.equal(checkRes.ok, true);
  const recheckRes = await workspace.validate({
    qid: 'Q937',
    locale: 'en',
    kind: 'recheck',
  });
  assert.equal(recheckRes.ok, true);
  assert.equal(subjectsCalls, 0);

  // Draft validation loads subjects once and resolves cached source paths
  const longPage = 'Einstein biography details and sources. '.repeat(15);
  const mockFetch = (async () =>
    new Response(
      `<html><head><title>Page</title></head><body><h1>Section</h1><p>${longPage}</p></body></html>`,
      { status: 200, headers: { 'content-type': 'text/html' } },
    )) as unknown as typeof fetch;
  await workspace.fetchSource('https://en.wikipedia.org/wiki/Albert_Einstein', {
    fetchImpl: mockFetch,
  });
  await workspace.fetchSource('https://example.org/eclipse', {
    fetchImpl: mockFetch,
  });
  await workspace.fetchSource('https://example.org/fridge', {
    fetchImpl: mockFetch,
  });

  const explicitDraftPath = path.join(root, 'custom.draft.json');
  await writeJsonFile(explicitDraftPath, sampleEnDraft());

  const draftRes = await workspace.validate({
    locale: 'en',
    kind: 'draft',
    filePath: explicitDraftPath,
  });
  assert.equal(draftRes.ok, true);
  assert.equal(draftRes.qid, 'Q937');
  assert.ok(draftRes.sources && Object.keys(draftRes.sources).length >= 3);
  assert.equal(subjectsCalls, 1);
});

test('workspace.applyPatch handles revise, post-patch validation failure, and polish', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profiles-apply-patch-ws-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const rawProfilesDir = path.join(root, 'raw');
  const workDir = path.join(root, '.work');
  const sourcesDir = path.join(workDir, 'sources');
  const longPage = 'Einstein biography details and sources. '.repeat(15);
  const mockFetch = (async () =>
    new Response(
      `<html><head><title>Page</title></head><body><h1>Section</h1><p>${longPage}</p></body></html>`,
      { status: 200, headers: { 'content-type': 'text/html' } },
    )) as unknown as typeof fetch;
  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    rawProfilesDir,
    workDir,
    sourcesDir,
    fetchImpl: mockFetch,
  });

  await workspace.fetchSource('https://en.wikipedia.org/wiki/Albert_Einstein');
  await workspace.fetchSource('https://example.org/eclipse');
  await workspace.fetchSource('https://example.org/fridge');

  const originalDraft = sampleEnDraft();
  const draftPath = workFile('Q937', 'en.draft.json', workDir);
  await writeJsonFile(draftPath, originalDraft);
  await writeJsonFile(
    workFile('Q937', 'en.check.json', workDir),
    sampleCheck({
      verdict: 'revise',
      blockers: [
        { path: 'overview', issue: 'Clarify wording.', fix: 'Rewrite.' },
      ],
    }),
  );

  // Invalid markup in patch fails post-validation and leaves draft untouched
  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    overview: 'Broken *italic* markup.',
  });
  const badResult = await workspace.applyPatch({ qid: 'Q937', locale: 'en' });
  assert.equal(badResult.ok, false);
  assert.ok(badResult.issues.some((issue) => issue.includes('**bold**')));
  const untouched = JSON.parse(await readFile(draftPath, 'utf8'));
  assert.equal(untouched.overview, originalDraft.overview);

  // Valid revise patch writes merged draft
  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    overview: 'Revised **overview** for Albert Einstein.',
  });
  const okResult = await workspace.applyPatch({ qid: 'Q937', locale: 'en' });
  assert.equal(okResult.ok, true);
  assert.deepEqual(okResult.patchedPaths, ['overview']);
  const updated = JSON.parse(await readFile(draftPath, 'utf8'));
  assert.equal(updated.overview, 'Revised **overview** for Albert Einstein.');

  // When recheck.json exists with a different blocker path, applyPatch enforces recheck.json over check.json
  await writeJsonFile(
    workFile('Q937', 'en.recheck.json', workDir),
    sampleCheck({
      verdict: 'revise',
      blockers: [
        {
          path: 'connections.0',
          issue: 'Clarify connection.',
          fix: 'Update connection reason.',
        },
      ],
    }),
  );
  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    connections: {
      '0': {
        qid: 'Q9021',
        reason: 'Updated connection reason for **Max Planck**.',
      },
    },
  });
  const recheckPatchResult = await workspace.applyPatch({
    qid: 'Q937',
    locale: 'en',
  });
  assert.equal(recheckPatchResult.ok, true);
  assert.deepEqual(recheckPatchResult.patchedPaths, ['connections.0']);
  const updatedFromRecheck = JSON.parse(await readFile(draftPath, 'utf8'));
  assert.equal(
    updatedFromRecheck.connections[0]?.reason,
    'Updated connection reason for **Max Planck**.',
  );

  // EN direct polish patch ignores check/recheck blocker paths and forbids drops
  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    overview: 'Polished **overview** for Albert Einstein.',
  });
  const enPolishResult = await workspace.applyPatch({
    qid: 'Q937',
    locale: 'en',
    polish: true,
  });
  assert.equal(enPolishResult.ok, true);
  assert.deepEqual(enPolishResult.patchedPaths, ['overview']);
  const polishedEn = JSON.parse(await readFile(draftPath, 'utf8'));
  assert.equal(
    polishedEn.overview,
    'Polished **overview** for Albert Einstein.',
  );
  await writeJsonFile(workFile('Q937', 'en.patch.json', workDir), {
    interestingFacts: { '0': null },
  });
  await assert.rejects(
    workspace.applyPatch({ qid: 'Q937', locale: 'en', polish: true }),
    /cannot drop array item: interestingFacts\.0/,
  );

  // RU direct polish patch succeeds without ru.check.json
  const en = sampleStoredEn();
  const sourceHash = computeEnglishSourceHash(en);
  await writeJsonFile(
    path.join(rawProfilesDir, 'people', 'Q937-albert-einstein.en.json'),
    en,
  );
  const ruDraftPath = workFile('Q937', 'ru.draft.json', workDir);
  await writeJsonFile(ruDraftPath, {
    qid: 'Q937',
    subjectDates: '1879–1955',
    sourceHash,
    overview: 'Альберт Эйнштейн изменил **современную физику**.',
    keyMoments: [
      {
        date: '1905',
        title: 'Год чудес',
        text: 'Он опубликовал **специальную теорию относительности** в Берне.',
        sourceUrl: en.keyMoments[0]?.sourceUrl,
      },
      {
        date: '1915–1919',
        title: 'Подтверждение затмением',
        text: 'Общая теория прошла проверку во время **затмения 1919 года**.',
        sourceUrl: en.keyMoments[1]?.sourceUrl,
      },
    ],
    interestingFacts: [
      {
        text: 'В **1930** году он запатентовал холодильник с Лео Силардом.',
        isLegend: false,
        sourceUrl: en.interestingFacts[0]?.sourceUrl,
      },
    ],
    connections: [
      { qid: 'Q9021', reason: 'Планк убедил Эйнштейна переехать в Берлин.' },
    ],
  });
  await writeJsonFile(workFile('Q937', 'ru.patch.json', workDir), {
    overview: 'Альберт Эйнштейн преобразил **современную физику**.',
  });

  const ruPolishResult = await workspace.applyPatch({
    qid: 'Q937',
    locale: 'ru',
    polish: true,
  });
  assert.equal(ruPolishResult.ok, true);
  const polishedRu = JSON.parse(await readFile(ruDraftPath, 'utf8'));
  assert.equal(
    polishedRu.overview,
    'Альберт Эйнштейн преобразил **современную физику**.',
  );
});

test('checkProfileFreshness and workspace.status flag RU structure-length mismatch as stale', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profiles-freshness-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const rawProfilesDir = path.join(root, 'raw');
  const workDir = path.join(root, '.work');

  const en = sampleStoredEn();
  const sourceHash = computeEnglishSourceHash(en);
  const ruLengthMismatch: StoredProfile = {
    ...en,
    keyMoments: en.keyMoments.slice(0, 1),
    meta: {
      ...en.meta,
      locale: 'ru',
      sourceHash,
    },
  };

  const freshness = checkProfileFreshness(ruLengthMismatch, '1879–1955', en);
  assert.equal(freshness.fresh, false);
  if (!freshness.fresh) {
    assert.equal(freshness.code, 'structure-length-mismatch');
  }

  await writeJsonFile(
    path.join(rawProfilesDir, 'people', 'Q937-albert-einstein.en.json'),
    en,
  );
  await writeJsonFile(
    path.join(rawProfilesDir, 'people', 'Q937-albert-einstein.ru.json'),
    ruLengthMismatch,
  );

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    rawProfilesDir,
    workDir,
  });
  const ruStatus = await workspace.status({ locale: 'ru', qids: ['Q937'] });
  assert.equal(ruStatus.items[0]?.stage, 'stale');
  assert.match(ruStatus.items[0]?.reason ?? '', /structure length/);
});

test('htmlToCleanMarkdown extracts <main>/<article> and strips images on non-Wikipedia HTML', () => {
  const articleBody =
    'NASA announced the milestone after extensive orbital testing of the life support system. '.repeat(
      5,
    );
  const withMain = `
    <html><body>
      <div class="mega-menu"><h2>Suggested Searches</h2><h3>Featured</h3><a href="/x"><img src="https://cdn.example/nav.jpg" alt="Nav"/></a></div>
      <main>
        <h1>Real Article Title</h1>
        <p><a href="/share"><img src="https://cdn.example/hero.jpg" alt="Hero"/></a></p>
        <p>${articleBody}</p>
      </main>
    </body></html>
  `;
  const mdMain = htmlToCleanMarkdown(withMain, 'https://www.nasa.gov/article');
  assert.ok(!mdMain.includes('Suggested Searches'));
  assert.ok(!mdMain.includes('cdn.example'));
  assert.ok(!mdMain.includes('](/share)'));
  assert.ok(mdMain.includes('# Real Article Title'));
  assert.ok(mdMain.includes('extensive orbital testing'));

  const withArticleOnly = `
    <html><body>
      <div class="chrome"><h2>Top Menu</h2></div>
      <article><h1>Fallback Article</h1><p>${articleBody}</p></article>
    </body></html>
  `;
  const mdArticle = htmlToCleanMarkdown(
    withArticleOnly,
    'https://example.org/story',
  );
  assert.ok(!mdArticle.includes('Top Menu'));
  assert.ok(mdArticle.includes('# Fallback Article'));

  const tinyMainFallback = `
    <html><body>
      <main><p>Too short</p></main>
      <div class="body"><h1>Full Fallback</h1><p>${articleBody}</p></div>
    </body></html>
  `;
  const mdFallback = htmlToCleanMarkdown(
    tinyMainFallback,
    'https://example.org/fallback',
  );
  assert.ok(mdFallback.includes('# Full Fallback'));
});

test('fetchSource blocks known bot-wall hosts after redirect and fetchSources surfaces new blockedHost', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'profiles-sources-redir-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const longBody = 'Readable body text for source verification. '.repeat(15);
  const mockFetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes('redir-to-nytimes')) {
      const resp = new Response('Forbidden', {
        status: 403,
        statusText: 'Forbidden',
      });
      Object.defineProperty(resp, 'url', {
        value: 'https://www.nytimes.com/2013/10/06/magazine/iphone.html',
      });
      return resp;
    }
    if (url.includes('new-403')) {
      const resp = new Response('Forbidden', {
        status: 403,
        statusText: 'Forbidden',
      });
      Object.defineProperty(resp, 'url', {
        value: 'https://www.newpaywall.example/article',
      });
      return resp;
    }
    if (url.includes('new-challenge')) {
      const resp = new Response(
        `<html><head><title>Just a moment...</title></head><body><p>Verify you are human ${longBody}</p></body></html>`,
        { status: 200, headers: { 'content-type': 'text/html' } },
      );
      Object.defineProperty(resp, 'url', {
        value: 'https://challenge.example/page',
      });
      return resp;
    }
    return new Response('Not Found', { status: 404, statusText: 'Not Found' });
  }) as unknown as typeof fetch;

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    sourcesDir: dir,
    fetchImpl: mockFetch,
  });

  const results = await workspace.fetchSources([
    'https://vertexaisearch.cloud.google.com/grounding-api-redirect/redir-to-nytimes',
    'https://vertexaisearch.cloud.google.com/grounding-api-redirect/new-403',
    'https://challenge.example/new-challenge',
    'https://example.org/missing-404',
  ]);

  // Known host after redirect: fails fast with known message and no new blockedHost
  assert.equal(results[0]?.ok, false);
  if (results[0] && !results[0].ok) {
    assert.match(results[0].error, /Blocked bot-wall host "nytimes\.com"/);
    assert.equal(results[0].blockedHost, undefined);
  }
  // Newly encountered HTTP 403: surfaces bare blockedHost
  assert.equal(results[1]?.ok, false);
  if (results[1] && !results[1].ok) {
    assert.equal(results[1].blockedHost, 'newpaywall.example');
  }
  // Newly encountered bot challenge: surfaces bare blockedHost
  assert.equal(results[2]?.ok, false);
  if (results[2] && !results[2].ok) {
    assert.equal(results[2].blockedHost, 'challenge.example');
  }
  // Ordinary 404: does not surface blockedHost
  assert.equal(results[3]?.ok, false);
  if (results[3] && !results[3].ok) {
    assert.equal(results[3].blockedHost, undefined);
  }
});

test('workspace.validateCommitted validates committed profiles and catches defects', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'profiles-committed-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const rawProfilesDir = path.join(root, 'raw');
  const workDir = path.join(root, '.work');

  const enPath = path.join(
    rawProfilesDir,
    'people',
    'Q937-albert-einstein.en.json',
  );
  await writeJsonFile(enPath, sampleStoredEn());

  const workspace = createProfileWorkspace({
    subjects: SUBJECTS,
    rawProfilesDir,
    workDir,
  });

  const okRes = await workspace.validateCommitted([enPath]);
  assert.equal(okRes.ok, true, okRes.issues.join('; '));
  assert.equal(okRes.checked, 1);

  // Introduce markup, bad connection, and stale subjectDates defects
  const badPath = path.join(
    rawProfilesDir,
    'people',
    'Q937-wrong-slug.en.json',
  );
  await writeJsonFile(
    badPath,
    sampleStoredEn({
      overview: 'Bad *italic* markup.',
      connections: [{ qid: 'Q999999', reason: 'Unknown target.' }],
      meta: {
        qid: 'Q937',
        locale: 'en',
        subjectDates: '1880–1955',
        approvedAt: '2026-11-26T00:00:00.000Z',
      },
    }),
  );

  const badRes = await workspace.validateCommitted([badPath]);
  assert.equal(badRes.ok, false);
  assert.ok(badRes.issues.some((i) => i.includes('expected path')));
  assert.ok(
    badRes.issues.some((i) => i.includes('markup other than **bold**')),
  );
  assert.ok(badRes.issues.some((i) => i.includes('Q999999')));
  assert.ok(badRes.issues.some((i) => i.includes('subjectDates')));
});

test('validateDraft enforces structured at/period Key Moment rules and catches BCE off-by-one errors', () => {
  const subjectByQid = new Map(SUBJECTS.map((s) => [s.qid, s]));
  const baseDraft = sampleEnDraft();

  // Valid at + period passes
  const ok = validateDraft(
    {
      ...baseDraft,
      keyMoments: [
        {
          ...baseDraft.keyMoments[0],
          at: { year: 1905, month: 6 },
        },
        {
          ...baseDraft.keyMoments[1],
          period: {
            start: { year: 1915, approximate: true },
            end: { year: 1919 },
          },
        },
      ],
    },
    { locale: 'en', subject: EINSTEIN, subjectByQid },
  );
  assert.equal(ok.ok, true, ok.issues.join('; '));

  // Mutually exclusive at and period fails schema
  const both = validateDraft(
    {
      ...baseDraft,
      keyMoments: [
        {
          ...baseDraft.keyMoments[0],
          at: { year: 1905 },
          period: { start: { year: 1905 }, end: { year: 1906 } },
        },
      ],
    },
    { locale: 'en', subject: EINSTEIN, subjectByQid },
  );
  assert.equal(both.ok, false);
  assert.ok(both.issues.some((i) => i.includes('both "at" and "period"')));

  // BCE off-by-one error (44 BCE written as -44 instead of -43) is caught
  const bceOffByOne = validateDraft(
    {
      ...baseDraft,
      keyMoments: [
        {
          ...baseDraft.keyMoments[0],
          date: '15 March 44 BCE',
          at: { year: -44, month: 3 },
        },
      ],
    },
    { locale: 'en', subject: EINSTEIN, subjectByQid },
  );
  assert.equal(bceOffByOne.ok, false);
  assert.ok(
    bceOffByOne.issues.some((i) =>
      i.includes('astronomical year for 44 BCE is -43'),
    ),
  );

  // Legacy BC/AD era labels in English dates or prose are caught, while non-date AD (e.g. Douglas AD bomber) passes
  const legacyEra = validateDraft(
    {
      ...baseDraft,
      keyMoments: [
        {
          ...baseDraft.keyMoments[0],
          date: 'c. AD 400',
          text: 'Text referencing **44 BC** and a Douglas AD bomber.',
        },
      ],
    },
    { locale: 'en', subject: EINSTEIN, subjectByQid },
  );
  assert.equal(legacyEra.ok, false);
  assert.ok(
    legacyEra.issues.some((i) => i.includes('keyMoments.0.date: use BCE/CE')),
  );
  assert.ok(
    legacyEra.issues.some((i) => i.includes('keyMoments.0.text: use BCE/CE')),
  );

  const nonDateAd = validateDraft(
    {
      ...baseDraft,
      keyMoments: [
        {
          ...baseDraft.keyMoments[0],
          text: 'Flew aboard a **Douglas AD bomber** in 1951.',
        },
      ],
    },
    { locale: 'en', subject: EINSTEIN, subjectByQid },
  );
  assert.equal(nonDateAd.ok, true, nonDateAd.issues.join('; '));

  // Russian drafts must omit at/period (inherited authoritatively from English)
  const en = sampleStoredEn();
  const ruWithAt = validateDraft(
    {
      qid: 'Q937',
      subjectDates: '1879–1955',
      sourceHash: computeEnglishSourceHash(en),
      overview: 'Альберт Эйнштейн изменил **современную физику**.',
      keyMoments: [
        {
          date: '1905',
          at: { year: 1905 },
          title: 'Год чудес',
          text: 'Он опубликовал **специальную теорию относительности** в Берне.',
          sourceUrl: en.keyMoments[0]?.sourceUrl,
        },
        {
          date: '1915–1919',
          title: 'Подтверждение затмением',
          text: 'Общая теория прошла проверку во время **затмения 1919 года**.',
          sourceUrl: en.keyMoments[1]?.sourceUrl,
        },
      ],
      interestingFacts: [
        {
          text: 'В **1930** году он запатентовал холодильник с Лео Силардом.',
          isLegend: false,
          sourceUrl: en.interestingFacts[0]?.sourceUrl,
        },
      ],
      connections: [
        { qid: 'Q9021', reason: 'Планк убедил Эйнштейна переехать в Берлин.' },
      ],
    },
    { locale: 'ru', subject: EINSTEIN, subjectByQid, englishProfile: en },
  );
  assert.equal(ruWithAt.ok, false);
  assert.ok(ruWithAt.issues.some((i) => i.includes('omit "at"/"period"')));
});
