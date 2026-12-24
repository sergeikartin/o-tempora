import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  type AgentMarkRecord,
  type CommandRecord,
  disableTimings,
  enableTimings,
  readTimings,
  summarizeTimings,
  type TimingRecord,
  timeSpan,
} from './timing.ts';

function mark(
  phase: AgentMarkRecord['phase'],
  stage: AgentMarkRecord['stage'],
  qid: string,
  at: string,
  extra: Partial<AgentMarkRecord> = {},
): AgentMarkRecord {
  return { kind: 'agent', phase, stage, qid, locale: 'en', at, ...extra };
}

function command(
  name: string,
  startedAt: string,
  durationMs: number,
  qids: string[] = [],
): CommandRecord {
  return {
    kind: 'command',
    runId: `${name}-${startedAt}`,
    name,
    startedAt,
    durationMs,
    bootMs: 300,
    ok: true,
    qids,
  };
}

test('summarizeTimings pairs agent marks and attributes CLI time', () => {
  const records: TimingRecord[] = [
    command('prepare', '2026-01-01T00:00:00.000Z', 4000, ['Q1', 'Q2']),
    mark('start', 'draft', 'Q1', '2026-01-01T00:00:10.000Z', {
      model: 'gemini-4-neon',
      thinkingLevel: 'high',
    }),
    command('fetch-source', '2026-01-01T00:00:20.000Z', 1500),
    mark('start', 'draft', 'Q2', '2026-01-01T00:00:30.000Z', {
      model: 'gemini-4-neon',
      thinkingLevel: 'high',
    }),
    command('fetch-source', '2026-01-01T00:00:40.000Z', 9000),
    command('validate', '2026-01-01T00:00:50.000Z', 700, ['Q2']),
    mark('end', 'draft', 'Q1', '2026-01-01T00:01:10.000Z', {
      outcome: 'pass',
    }),
    mark('end', 'draft', 'Q2', '2026-01-01T00:01:30.000Z'),
    mark('start', 'check', 'Q1', '2026-01-01T00:02:00.000Z'),
  ];

  const report = summarizeTimings(records);

  const q1 = report.qids.find((timeline) => timeline.qid === 'Q1');
  assert.equal(q1?.stages[0]?.durationMs, 60_000);
  assert.equal(
    q1?.stages[0]?.cliMs,
    1800,
    'sole running stage owns QID-less commands (boot included)',
  );
  assert.equal(q1?.stages[0]?.outcome, 'pass');
  const q2 = report.qids.find((timeline) => timeline.qid === 'Q2');
  assert.equal(q2?.stages[0]?.cliMs, 1000);
  assert.equal(
    report.unattributedCommands,
    1,
    'overlapping QID-less fetch is ambiguous',
  );

  const draftStats = report.agentStages['en:draft gemini-4-neon high'];
  assert.equal(draftStats?.count, 2);
  assert.equal(draftStats?.maxMs, 60_000);
  assert.equal(report.commands['fetch-source']?.count, 2);
  assert.deepEqual(
    report.openStages.map((open) => `${open.qid}:${open.stage}`),
    ['Q1:check'],
  );

  const filtered = summarizeTimings(records, {
    qids: ['Q2'],
    since: '2026-01-01T00:00:05.000Z',
  });
  assert.deepEqual(
    filtered.qids.map((timeline) => timeline.qid),
    ['Q2'],
  );
  assert.deepEqual(Object.keys(filtered.commands), ['validate']);
});

test('timeSpan records only while timings are enabled', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'profiles-timing-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, 'timings.jsonl');

  assert.equal(await timeSpan('ignored', {}, async () => 1), 1);
  assert.deepEqual((await readTimings(filePath)).records, []);

  const runId = enableTimings(filePath);
  t.after(disableTimings);
  await timeSpan(
    'fetch-source.url',
    { url: 'https://example.org/a' },
    async () => ({ cached: true }),
    (result) => ({ cached: result.cached }),
  );
  await assert.rejects(
    timeSpan('fetch-source.url', { url: 'https://example.org/b' }, async () => {
      throw new Error('HTTP 503');
    }),
  );
  await writeFile(filePath, `${await readFile(filePath, 'utf8')}not json\n`);

  const { records, skippedLines } = await readTimings(filePath);
  assert.equal(skippedLines, 1);
  assert.equal(records.length, 2);
  const [hit, failure] = records;
  assert.equal(hit?.kind === 'span' && hit.runId, runId);
  assert.equal(hit?.kind === 'span' && hit.attrs?.cached, true);
  assert.equal(failure?.kind === 'span' && failure.ok, false);
  assert.equal(failure?.kind === 'span' && failure.error, 'HTTP 503');

  const report = summarizeTimings(records);
  assert.deepEqual(Object.keys(report.spans).sort(), [
    'fetch-source.url',
    'fetch-source.url (cached)',
  ]);
  assert.equal(report.slowestSpans.length, 1);
});
