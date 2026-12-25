import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { z } from 'zod';
import { ProfileLocaleSchema } from '../profile-model/index.ts';
import { WORK_DIR } from './store.ts';

export const TIMINGS_PATH =
  process.env.PROFILES_TIMINGS_FILE || path.join(WORK_DIR, 'timings.jsonl');

export const AgentStageSchema = z.enum(['draft', 'check', 'revise', 'recheck']);
export type AgentStage = z.infer<typeof AgentStageSchema>;

const SpanAttrsSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]),
);
export type SpanAttrs = z.infer<typeof SpanAttrsSchema>;

const CommandRecordSchema = z.object({
  kind: z.literal('command'),
  runId: z.string(),
  name: z.string(),
  startedAt: z.string(),
  durationMs: z.number(),
  bootMs: z.number(),
  ok: z.boolean(),
  error: z.string().optional(),
  qids: z.array(z.string()),
  locale: ProfileLocaleSchema.optional(),
});

const SpanRecordSchema = z.object({
  kind: z.literal('span'),
  runId: z.string(),
  name: z.string(),
  startedAt: z.string(),
  durationMs: z.number(),
  ok: z.boolean(),
  error: z.string().optional(),
  attrs: SpanAttrsSchema.optional(),
});

const AgentMarkRecordSchema = z.object({
  kind: z.literal('agent'),
  phase: z.enum(['start', 'end']),
  stage: AgentStageSchema,
  qid: z.string(),
  locale: ProfileLocaleSchema,
  at: z.string(),
  model: z.string().optional(),
  thinkingLevel: z.string().optional(),
  outcome: z.string().optional(),
});

const TimingRecordSchema = z.discriminatedUnion('kind', [
  CommandRecordSchema,
  SpanRecordSchema,
  AgentMarkRecordSchema,
]);

export type CommandRecord = z.infer<typeof CommandRecordSchema>;
export type SpanRecord = z.infer<typeof SpanRecordSchema>;
export type AgentMarkRecord = z.infer<typeof AgentMarkRecordSchema>;
export type TimingRecord = z.infer<typeof TimingRecordSchema>;

interface TimingSink {
  filePath: string;
  runId: string;
}

let sink: TimingSink | undefined;
let warnedWriteFailure = false;

// Nested spans are only recorded inside a CLI run, so library callers and tests write nothing.
export function enableTimings(filePath = TIMINGS_PATH): string {
  const runId = randomUUID();
  sink = { filePath, runId };
  return runId;
}

export function disableTimings(): void {
  sink = undefined;
}

export function appendTimingRecord(
  record: TimingRecord,
  filePath = sink?.filePath ?? TIMINGS_PATH,
): void {
  try {
    mkdirSync(path.dirname(filePath), { recursive: true });
    // Single short O_APPEND writes keep lines intact across parallel CLI processes.
    appendFileSync(filePath, `${JSON.stringify(record)}\n`);
  } catch (error) {
    if (!warnedWriteFailure) {
      warnedWriteFailure = true;
      console.error(`Could not write timing record: ${errorMessage(error)}`);
    }
  }
}

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.length > 300 ? `${message.slice(0, 300)}…` : message;
}

function roundMs(ms: number): number {
  return Math.round(ms);
}

function writeSpan(
  active: TimingSink,
  name: string,
  startedAt: string,
  t0: number,
  attrs: SpanAttrs,
  error?: unknown,
): void {
  appendTimingRecord(
    {
      kind: 'span',
      runId: active.runId,
      name,
      startedAt,
      durationMs: roundMs(performance.now() - t0),
      ok: error === undefined,
      ...(error !== undefined ? { error: errorMessage(error) } : {}),
      ...(Object.keys(attrs).length > 0 ? { attrs } : {}),
    },
    active.filePath,
  );
}

export async function timeSpan<T>(
  name: string,
  attrs: SpanAttrs,
  fn: () => Promise<T>,
  resultAttrs?: (result: T) => SpanAttrs,
): Promise<T> {
  const active = sink;
  if (!active) return fn();
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  try {
    const result = await fn();
    writeSpan(active, name, startedAt, t0, {
      ...attrs,
      ...resultAttrs?.(result),
    });
    return result;
  } catch (error) {
    writeSpan(active, name, startedAt, t0, attrs, error ?? 'unknown error');
    throw error;
  }
}

export function timeSpanSync<T>(
  name: string,
  attrs: SpanAttrs,
  fn: () => T,
): T {
  const active = sink;
  if (!active) return fn();
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  try {
    const result = fn();
    writeSpan(active, name, startedAt, t0, attrs);
    return result;
  } catch (error) {
    writeSpan(active, name, startedAt, t0, attrs, error ?? 'unknown error');
    throw error;
  }
}

export interface CommandTimingInput {
  name: string;
  qids: string[];
  locale?: z.infer<typeof ProfileLocaleSchema>;
  startedAt: string;
  t0: number;
  error?: unknown;
  failed: boolean;
}

export function recordCommand({
  name,
  qids,
  locale,
  startedAt,
  t0,
  error,
  failed,
}: CommandTimingInput): void {
  const active = sink;
  if (!active) return;
  appendTimingRecord(
    {
      kind: 'command',
      runId: active.runId,
      name,
      startedAt,
      durationMs: roundMs(performance.now() - t0),
      bootMs: roundMs(t0),
      ok: !failed,
      ...(error !== undefined ? { error: errorMessage(error) } : {}),
      qids,
      ...(locale ? { locale } : {}),
    },
    active.filePath,
  );
}

export interface ReadTimingsResult {
  records: TimingRecord[];
  skippedLines: number;
}

export async function readTimings(
  filePath = TIMINGS_PATH,
): Promise<ReadTimingsResult> {
  let raw: string;
  try {
    raw = await readFile(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { records: [], skippedLines: 0 };
    }
    throw error;
  }
  const records: TimingRecord[] = [];
  let skippedLines = 0;
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try {
      const parsed = TimingRecordSchema.safeParse(JSON.parse(line));
      if (parsed.success) records.push(parsed.data);
      else skippedLines++;
    } catch {
      skippedLines++;
    }
  }
  return { records, skippedLines };
}

export interface DurationStats {
  count: number;
  totalMs: number;
  meanMs: number;
  p50Ms: number;
  p90Ms: number;
  maxMs: number;
}

function durationStats(values: number[]): DurationStats {
  const sorted = [...values].sort((a, b) => a - b);
  const rank = (p: number) =>
    sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] ?? 0;
  const totalMs = sorted.reduce((sum, value) => sum + value, 0);
  return {
    count: sorted.length,
    totalMs,
    meanMs: sorted.length > 0 ? roundMs(totalMs / sorted.length) : 0,
    p50Ms: rank(0.5),
    p90Ms: rank(0.9),
    maxMs: sorted[sorted.length - 1] ?? 0,
  };
}

export interface AgentInterval {
  qid: string;
  locale: z.infer<typeof ProfileLocaleSchema>;
  stage: AgentStage;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  // CLI wall-clock (Node boot + command) inside the interval; the remainder is model, tool, npm, and harness time.
  cliMs: number;
  cliCommands: number;
  model?: string;
  thinkingLevel?: string;
  outcome?: string;
}

export interface QidTimeline {
  qid: string;
  locale: z.infer<typeof ProfileLocaleSchema>;
  wallMs: number;
  stages: AgentInterval[];
}

export interface TimingReport {
  records: number;
  skippedLines: number;
  agentStages: Record<string, DurationStats & { cliMs: DurationStats }>;
  commands: Record<string, DurationStats & { bootMs: DurationStats }>;
  spans: Record<string, DurationStats>;
  slowestSpans: SpanRecord[];
  qids: QidTimeline[];
  openStages: AgentMarkRecord[];
  unattributedCommands: number;
}

export interface SummarizeOptions {
  qids?: string[];
  since?: string;
}

function recordTime(record: TimingRecord): string {
  return record.kind === 'agent' ? record.at : record.startedAt;
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = groups.get(k);
    if (list) list.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

function pairAgentMarks(marks: AgentMarkRecord[]): {
  intervals: Omit<AgentInterval, 'cliMs' | 'cliCommands'>[];
  open: AgentMarkRecord[];
} {
  const openByKey = new Map<string, AgentMarkRecord[]>();
  const intervals: Omit<AgentInterval, 'cliMs' | 'cliCommands'>[] = [];
  for (const mark of marks) {
    const key = `${mark.qid}|${mark.locale}|${mark.stage}`;
    const stack = openByKey.get(key) ?? [];
    if (mark.phase === 'start') {
      stack.push(mark);
      openByKey.set(key, stack);
      continue;
    }
    const start = stack.pop();
    if (!start) continue;
    intervals.push({
      qid: mark.qid,
      locale: mark.locale,
      stage: mark.stage,
      startedAt: start.at,
      endedAt: mark.at,
      durationMs: Date.parse(mark.at) - Date.parse(start.at),
      ...(start.model ? { model: start.model } : {}),
      ...(start.thinkingLevel ? { thinkingLevel: start.thinkingLevel } : {}),
      ...(mark.outcome ? { outcome: mark.outcome } : {}),
    });
  }
  return { intervals, open: [...openByKey.values()].flat() };
}

export function summarizeTimings(
  records: TimingRecord[],
  { qids, since }: SummarizeOptions = {},
  skippedLines = 0,
): TimingReport {
  const sinceMs = since ? Date.parse(since) : undefined;
  if (since && Number.isNaN(sinceMs)) {
    throw new Error(`Invalid since timestamp "${since}"`);
  }
  const inWindow = records
    .filter(
      (record) =>
        sinceMs === undefined || Date.parse(recordTime(record)) >= sinceMs,
    )
    .sort((a, b) => Date.parse(recordTime(a)) - Date.parse(recordTime(b)));

  const commands = inWindow.filter(
    (record): record is CommandRecord => record.kind === 'command',
  );
  const marks = inWindow.filter(
    (record): record is AgentMarkRecord => record.kind === 'agent',
  );
  const { intervals: rawIntervals, open } = pairAgentMarks(marks);

  // Commands without a QID are attributed to an agent interval only when exactly one was running.
  const commandOwners = new Map<CommandRecord, number[]>();
  let unattributedCommands = 0;
  for (const command of commands) {
    const at = Date.parse(command.startedAt);
    const overlapping = rawIntervals
      .map((interval, index) => ({ interval, index }))
      .filter(
        ({ interval }) =>
          at >= Date.parse(interval.startedAt) &&
          at <= Date.parse(interval.endedAt),
      );
    const owners =
      command.qids.length > 0
        ? overlapping.filter(({ interval }) =>
            command.qids.includes(interval.qid),
          )
        : overlapping.length === 1
          ? overlapping
          : [];
    if (owners.length === 0 && overlapping.length > 0) unattributedCommands++;
    commandOwners.set(
      command,
      owners.map(({ index }) => index),
    );
  }

  const intervals: AgentInterval[] = rawIntervals.map((interval, index) => {
    const owned = commands.filter((command) =>
      commandOwners.get(command)?.includes(index),
    );
    return {
      ...interval,
      cliMs: owned.reduce(
        (sum, command) => sum + command.bootMs + command.durationMs,
        0,
      ),
      cliCommands: owned.length,
    };
  });

  const qidFilter = qids && qids.length > 0 ? new Set(qids) : undefined;
  const selectedIntervals = qidFilter
    ? intervals.filter((interval) => qidFilter.has(interval.qid))
    : intervals;
  const selectedCommands = qidFilter
    ? commands.filter((command) =>
        command.qids.some((qid) => qidFilter.has(qid)),
      )
    : commands;
  const selectedRunIds = new Set(selectedCommands.map((c) => c.runId));
  const selectedSpans = inWindow.filter(
    (record): record is SpanRecord =>
      record.kind === 'span' &&
      (!qidFilter ||
        selectedRunIds.has(record.runId) ||
        (typeof record.attrs?.qid === 'string' &&
          qidFilter.has(record.attrs.qid))),
  );

  const agentStages: TimingReport['agentStages'] = {};
  for (const [key, group] of groupBy(selectedIntervals, (interval) =>
    [
      `${interval.locale}:${interval.stage}`,
      interval.model,
      interval.thinkingLevel,
    ]
      .filter(Boolean)
      .join(' '),
  )) {
    agentStages[key] = {
      ...durationStats(group.map((interval) => interval.durationMs)),
      cliMs: durationStats(group.map((interval) => interval.cliMs)),
    };
  }

  const commandStats: TimingReport['commands'] = {};
  for (const [name, group] of groupBy(selectedCommands, (c) => c.name)) {
    commandStats[name] = {
      ...durationStats(group.map((command) => command.durationMs)),
      bootMs: durationStats(group.map((command) => command.bootMs)),
    };
  }

  const spanStats: TimingReport['spans'] = {};
  for (const [name, group] of groupBy(selectedSpans, (span) =>
    span.attrs?.cached === true ? `${span.name} (cached)` : span.name,
  )) {
    spanStats[name] = durationStats(group.map((span) => span.durationMs));
  }

  const timelines: QidTimeline[] = [];
  for (const group of groupBy(
    selectedIntervals,
    (interval) => `${interval.qid}|${interval.locale}`,
  ).values()) {
    const first = group[0];
    if (!first) continue;
    const start = Math.min(...group.map((i) => Date.parse(i.startedAt)));
    const end = Math.max(...group.map((i) => Date.parse(i.endedAt)));
    timelines.push({
      qid: first.qid,
      locale: first.locale,
      wallMs: end - start,
      stages: group,
    });
  }

  return {
    records: inWindow.length,
    skippedLines,
    agentStages,
    commands: commandStats,
    spans: spanStats,
    slowestSpans: [...selectedSpans]
      .filter((span) => span.attrs?.cached !== true)
      .sort((a, b) => b.durationMs - a.durationMs)
      .slice(0, 10),
    qids: timelines,
    openStages: qidFilter
      ? open.filter((mark) => qidFilter.has(mark.qid))
      : open,
    unattributedCommands,
  };
}
