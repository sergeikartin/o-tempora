import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  mkdir,
  open,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { NodeHtmlMarkdown } from 'node-html-markdown';
import { isSafePublicHttpUrl } from '../profile-model/index.ts';
import { SOURCES_DIR } from './store.ts';
import { timeSpan } from './timing.ts';

const USER_AGENT =
  'O-Tempora-DataPipeline/2.0 (https://github.com/o-tempora; historical timeline)';
const FETCH_TIMEOUT_MS = 20_000;
const MIN_CONTENT_CHARS = 200;
const WIKIPEDIA_MIN_GAP_MS = 350;
const INDEX_LOCK_TIMEOUT_MS = 10_000;
const INDEX_LOCK_STALE_MS = 30_000;
const INDEX_LOCK_RETRY_MIN_MS = 10;
const INDEX_LOCK_RETRY_MAX_MS = 40;

const KNOWN_BOT_WALL_HOSTS = readFileSync(
  new URL('./bot-wall-hosts.txt', import.meta.url),
  'utf8',
)
  .split(/\r?\n/)
  .map((line) => line.trim().toLowerCase())
  .filter((line) => line.length > 0 && !line.startsWith('#'));

function bareDomain(url: string): string {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
}

export class BotWallError extends Error {
  readonly host: string;
  readonly known: boolean;

  constructor(host: string, known: boolean, message: string) {
    super(message);
    this.name = 'BotWallError';
    this.host = host;
    this.known = known;
  }
}

function findKnownBotWallHost(url: string): string | undefined {
  const host = new URL(url).hostname.toLowerCase();
  return KNOWN_BOT_WALL_HOSTS.find(
    (blocked) => host === blocked || host.endsWith(`.${blocked}`),
  );
}

const BOT_WALL_PATTERNS = [
  /just a moment\.\.\./i,
  /attention required!\s*\|\s*cloudflare/i,
  /verify you are human/i,
  /enable javascript and cookies to continue/i,
  /access denied.*reference #/i,
  /pardon our interruption/i,
];

const BASE_IGNORE_TAGS = [
  'script',
  'style',
  'noscript',
  'template',
  'nav',
  'footer',
  'aside',
  'header',
  'form',
  'iframe',
  'svg',
  'button',
  'img',
  'picture',
];

const WIKIPEDIA_NOISE_CLASSES = new Set([
  'navbox',
  'navbox-styles',
  'vertical-navbox',
  'sistersitebox',
  'mw-authority-control',
  'reflist',
  'refbegin',
  'mw-references-wrap',
  'references',
  'mw-cite-backlink',
  'mw-editsection',
  'mw-jump-link',
  'mw-indicators',
  'shortdescription',
  'hatnote',
  'catlinks',
  'printfooter',
  'noprint',
  'mw-empty-elt',
  'ambox',
  'tmbox',
  'ombox',
  'cmbox',
  'fmbox',
  'mbox-small',
  'toc',
  'vector-header',
  'vector-header-container',
  'vector-page-toolbar',
  'vector-column-start',
  'vector-column-end',
  'vector-pinnable-element',
  'mw-footer',
  'mw-footer-container',
  'mw-navigation',
  'infobox',
  'infobox_v3',
  'sidebar',
  'thumb',
  'thumbinner',
  'gallery',
  'metadata',
]);

const WIKIPEDIA_NOISE_IDS = new Set([
  'mw-navigation',
  'mw-head',
  'mw-panel',
  'footer',
  'catlinks',
  'siteNotice',
  'toc',
  'p-lang-btn',
  'vector-toc',
]);

const WIKIPEDIA_TAIL_HEADING_RE =
  /^##\s+(?:See also|References|External links|Further reading|Bibliography|Citations|Footnotes|Примечания|Ссылки|Литература|См\.\s*также)\s*$/im;

function hasWikipediaNoiseMarker(node: {
  getAttribute(name: string): string | null | undefined;
}): boolean {
  const id = node.getAttribute('id');
  if (id && WIKIPEDIA_NOISE_IDS.has(id)) return true;
  const classAttr = node.getAttribute('class');
  if (!classAttr) return false;
  for (const token of classAttr.split(/\s+/)) {
    if (WIKIPEDIA_NOISE_CLASSES.has(token)) return true;
  }
  return false;
}

const markdownConverter = new NodeHtmlMarkdown({
  ignore: BASE_IGNORE_TAGS,
  maxConsecutiveNewlines: 2,
});

function isInternalWikipediaHref(href: string): boolean {
  if (
    !href ||
    href.startsWith('/wiki/') ||
    href.startsWith('/w/') ||
    href.startsWith('#')
  ) {
    return true;
  }
  try {
    const parsed = new URL(href.startsWith('//') ? `https:${href}` : href);
    return (
      /(^|\.)wikipedia\.org$/i.test(parsed.hostname) &&
      (parsed.pathname.startsWith('/wiki/') ||
        parsed.pathname.startsWith('/w/'))
    );
  } catch {
    return false;
  }
}

function createWikipediaMarkdownConverter(): NodeHtmlMarkdown {
  const converter = new NodeHtmlMarkdown({
    ignore: [...BASE_IGNORE_TAGS, 'img'],
    maxConsecutiveNewlines: 2,
  });

  const delegate = (
    orig: ReturnType<typeof converter.translators.get>,
    ctx: Parameters<Extract<typeof orig, (...args: never[]) => unknown>>[0],
  ) => (typeof orig === 'function' ? orig(ctx) : (orig ?? {}));

  for (const tag of [
    'div',
    'table',
    'ul',
    'ol',
    'span',
    'p',
    'section',
    'figure',
  ]) {
    const orig = converter.translators.get(tag);
    converter.translators.set(tag, (ctx) =>
      hasWikipediaNoiseMarker(ctx.node)
        ? { ignore: true }
        : delegate(orig, ctx),
    );
  }

  const origSup = converter.translators.get('sup');
  converter.translators.set('sup', (ctx) => {
    const cls = ctx.node.getAttribute('class') ?? '';
    if (/\b(reference|noprint|Inline-Template)\b/.test(cls)) {
      return { ignore: true };
    }
    return delegate(origSup, ctx);
  });

  const origA = converter.translators.get('a');
  converter.translators.set('a', (ctx) => {
    const href = (ctx.node.getAttribute('href') ?? '').trim();
    if (isInternalWikipediaHref(href)) {
      return { recurse: true };
    }
    return delegate(origA, ctx);
  });

  return converter;
}

const wikipediaMarkdownConverter = createWikipediaMarkdownConverter();

export function isWikipediaUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    return /(^|\.)wikipedia\.org$/i.test(new URL(rawUrl).hostname);
  } catch {
    return false;
  }
}

export interface SourceHeading {
  level: number;
  heading: string;
  line: number;
}

export interface SourceIndexEntry {
  hash: string;
  file: string;
  requestedUrl: string;
  finalUrl: string;
  title: string;
  fetchedAt: string;
  lineCount: number;
}

export type SourceIndex = Record<string, SourceIndexEntry>;

export interface FetchedSourceSummary {
  requestedUrl: string;
  finalUrl: string;
  title: string;
  path: string;
  lineCount: number;
  headings: SourceHeading[];
  cached: boolean;
}

// Strip `#fragment` so section-anchor citations resolve to the fetched page.
export function canonicalSourceKey(rawUrl: string): string {
  const url = new URL(rawUrl);
  url.hash = '';
  return url.href;
}

export function extractHtmlTitle(html: string): string {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!match?.[1]) return '';
  return match[1]
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagBlocks(html: string, tagName: 'main' | 'article'): string[] {
  const blocks: string[] = [];
  const tagRe = new RegExp(`<(\\/?)${tagName}(?=[\\s>/])[^>]*>`, 'gi');
  let depth = 0;
  let contentStart = -1;

  for (const match of html.matchAll(tagRe)) {
    const isClosing = match[1] === '/';
    const idx = match.index ?? 0;
    if (!isClosing) {
      if (depth === 0) contentStart = idx + match[0].length;
      depth += 1;
    } else if (depth > 0) {
      depth -= 1;
      if (depth === 0 && contentStart !== -1) {
        blocks.push(html.slice(contentStart, idx));
        contentStart = -1;
      }
    }
  }
  return blocks;
}

function convertAndCleanMarkdown(
  html: string,
  converter: NodeHtmlMarkdown,
): string {
  return converter
    .translate(html)
    .replace(/\[\s*\]\([^)]*\)/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function htmlToCleanMarkdown(html: string, url?: string): string {
  const isWiki = isWikipediaUrl(url);
  // Strip noisy edit links, embedded scripts/styles, and images before conversion.
  let withoutNoise = html
    .replace(/<span class="mw-editsection">[\s\S]*?<\/span>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<img\b[^>]*>/gi, '');
  if (isWiki) {
    withoutNoise = withoutNoise.replace(
      /<sup[^>]*class="[^"]*\b(?:reference|noprint|Inline-Template)\b[^"]*"[^>]*>[\s\S]*?<\/sup>/gi,
      '',
    );
  }
  const converter = isWiki ? wikipediaMarkdownConverter : markdownConverter;
  let markdown: string | undefined;

  if (!isWiki) {
    for (const tag of ['main', 'article'] as const) {
      const blocks = extractTagBlocks(withoutNoise, tag);
      let best: string | undefined;
      for (const block of blocks) {
        const candidate = convertAndCleanMarkdown(block, converter);
        if (
          candidate.length >= MIN_CONTENT_CHARS &&
          (!best || candidate.length > best.length)
        ) {
          best = candidate;
        }
      }
      if (best) {
        markdown = best;
        break;
      }
    }
  }

  markdown ??= convertAndCleanMarkdown(withoutNoise, converter);

  if (isWiki) {
    markdown = markdown.replace(/^\|[^\n]*$/gm, (line) =>
      line.replace(/ {2,}/g, ' '),
    );
    const tailMatch = WIKIPEDIA_TAIL_HEADING_RE.exec(markdown);
    if (tailMatch && tailMatch.index > 0) {
      markdown = markdown.slice(0, tailMatch.index).trim();
    }
  }
  return markdown;
}

export function resolveDraftSourcePaths(
  raw: unknown,
  sourceIndex: SourceIndex,
  sourcesDir = SOURCES_DIR,
): Record<string, string | null> {
  const result: Record<string, string | null> = {};
  if (!raw || typeof raw !== 'object') return result;
  const obj = raw as { keyMoments?: unknown; interestingFacts?: unknown };
  const items = [
    ...(Array.isArray(obj.keyMoments) ? obj.keyMoments : []),
    ...(Array.isArray(obj.interestingFacts) ? obj.interestingFacts : []),
  ];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const url = (item as { sourceUrl?: unknown }).sourceUrl;
    if (typeof url !== 'string' || !url.trim() || url in result) continue;
    try {
      const entry = sourceIndex[canonicalSourceKey(url)];
      result[url] = entry ? path.join(sourcesDir, entry.file) : null;
    } catch {
      result[url] = null;
    }
  }
  return result;
}

export function extractMarkdownHeadings(markdown: string): SourceHeading[] {
  const headings: SourceHeading[] = [];
  const lines = markdown.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    const match = /^(#{1,3})\s+(.+?)\s*#*$/.exec(line);
    if (!match?.[1] || !match[2]) continue;
    headings.push({
      level: match[1].length,
      heading: match[2].trim(),
      line: i + 1,
    });
  }
  return headings;
}

function isBotWall(title: string, body: string): boolean {
  const sample = `${title}\n${body.slice(0, 2000)}`;
  return BOT_WALL_PATTERNS.some((pattern) => pattern.test(sample));
}

export async function readSourceIndex(
  sourcesDir = SOURCES_DIR,
): Promise<SourceIndex> {
  try {
    const raw = await readFile(path.join(sourcesDir, 'index.json'), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as SourceIndex;
    }
  } catch {}
  return {};
}

async function writeFileAtomic(
  filePath: string,
  content: string,
): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeFile(tempPath, content, 'utf8');
    await rename(tempPath, filePath);
  } catch (error) {
    await rm(tempPath, { force: true });
    throw error;
  }
}

async function withIndexLock<T>(
  sourcesDir: string,
  fn: () => Promise<T>,
): Promise<T> {
  await mkdir(sourcesDir, { recursive: true });
  const lockPath = path.join(sourcesDir, 'index.json.lock');
  const deadline = Date.now() + INDEX_LOCK_TIMEOUT_MS;

  while (true) {
    let handle: Awaited<ReturnType<typeof open>>;
    try {
      handle = await open(lockPath, 'wx');
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code !== 'EEXIST') throw error;

      try {
        const info = await stat(lockPath);
        if (Date.now() - info.mtimeMs >= INDEX_LOCK_STALE_MS) {
          await rm(lockPath, { force: true });
          continue;
        }
      } catch (statError) {
        if ((statError as NodeJS.ErrnoException)?.code === 'ENOENT') {
          continue;
        }
        throw statError;
      }

      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for source index lock: ${lockPath}`);
      }
      const delayMs =
        INDEX_LOCK_RETRY_MIN_MS +
        Math.floor(
          Math.random() *
            (INDEX_LOCK_RETRY_MAX_MS - INDEX_LOCK_RETRY_MIN_MS + 1),
        );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      continue;
    }

    try {
      try {
        await handle.writeFile(
          JSON.stringify({
            pid: process.pid,
            createdAt: new Date().toISOString(),
          }),
          'utf8',
        );
      } finally {
        await handle.close();
      }
      return await fn();
    } finally {
      await rm(lockPath, { force: true });
    }
  }
}

async function updateSourceIndex(
  sourcesDir: string,
  entries: SourceIndex,
): Promise<void> {
  await withIndexLock(sourcesDir, async () => {
    const current = await readSourceIndex(sourcesDir);
    const next: SourceIndex = { ...current, ...entries };
    await writeFileAtomic(
      path.join(sourcesDir, 'index.json'),
      JSON.stringify(next, null, 2),
    );
  });
}

let lastWikipediaRequestMs = 0;
async function paceWikipedia(url: string): Promise<void> {
  const host = new URL(url).hostname;
  if (!host.endsWith('wikipedia.org') && !host.endsWith('wikidata.org')) return;
  const now = Date.now();
  const waitMs = WIKIPEDIA_MIN_GAP_MS - (now - lastWikipediaRequestMs);
  if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
  lastWikipediaRequestMs = Date.now();
}

export interface FetchSourceOptions {
  sourcesDir?: string;
  refresh?: boolean;
  fetchImpl?: typeof fetch;
}

export function fetchSource(
  rawUrl: string,
  options: FetchSourceOptions = {},
): Promise<FetchedSourceSummary> {
  return timeSpan(
    'fetch-source.url',
    { url: rawUrl },
    () => fetchSourceUntimed(rawUrl, options),
    (summary) => ({ cached: summary.cached }),
  );
}

async function fetchSourceUntimed(
  rawUrl: string,
  {
    sourcesDir = SOURCES_DIR,
    refresh = false,
    fetchImpl = fetch,
  }: FetchSourceOptions,
): Promise<FetchedSourceSummary> {
  if (!isSafePublicHttpUrl(rawUrl)) {
    throw new Error(`Unsupported source URL: ${rawUrl}`);
  }
  const blockedHost = findKnownBotWallHost(rawUrl);
  if (blockedHost) {
    throw new BotWallError(
      blockedHost,
      true,
      `Blocked bot-wall host "${blockedHost}" for ${rawUrl}; pick another readable source`,
    );
  }
  const requestedKey = canonicalSourceKey(rawUrl);
  const existing = !refresh
    ? (await readSourceIndex(sourcesDir))[requestedKey]
    : undefined;
  if (existing) {
    const filePath = path.join(sourcesDir, existing.file);
    try {
      const content = await readFile(filePath, 'utf8');
      return {
        requestedUrl: requestedKey,
        finalUrl: existing.finalUrl,
        title: existing.title,
        path: filePath,
        lineCount: content.split('\n').length,
        headings: extractMarkdownHeadings(content),
        cached: true,
      };
    } catch {
      // Cache file missing on disk; fall through to re-fetch.
    }
  }

  await paceWikipedia(requestedKey);
  const response = await fetchImpl(requestedKey, {
    redirect: 'follow',
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html, text/plain;q=0.9, */*;q=0.1',
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  const finalKey = canonicalSourceKey(response.url || requestedKey);
  const blockedFinalHost = findKnownBotWallHost(finalKey);
  if (blockedFinalHost) {
    throw new BotWallError(
      blockedFinalHost,
      true,
      `Blocked bot-wall host "${blockedFinalHost}" for ${finalKey}; pick another readable source`,
    );
  }

  if (!response.ok) {
    if (response.status === 403) {
      throw new BotWallError(
        bareDomain(finalKey),
        false,
        `Failed to fetch ${requestedKey}: HTTP ${response.status} ${response.statusText}`,
      );
    }
    throw new Error(
      `Failed to fetch ${requestedKey}: HTTP ${response.status} ${response.statusText}`,
    );
  }

  const contentType = (
    response.headers.get('content-type') ?? ''
  ).toLowerCase();
  if (
    contentType &&
    !contentType.includes('text/html') &&
    !contentType.includes('text/plain') &&
    !contentType.includes('application/xhtml')
  ) {
    throw new Error(
      `Unsupported content-type "${contentType}" for ${requestedKey} (HTML or plain text required)`,
    );
  }

  const rawBody = await response.text();
  const isHtml =
    !contentType.includes('text/plain') &&
    (contentType.includes('html') || /<html|<body|<p[\s>]/i.test(rawBody));
  const title = isHtml ? extractHtmlTitle(rawBody) : '';
  const body = isHtml ? htmlToCleanMarkdown(rawBody, finalKey) : rawBody.trim();

  if (isBotWall(title, body)) {
    throw new BotWallError(
      bareDomain(finalKey),
      false,
      `Blocked by bot challenge or access wall at ${finalKey} ("${title}")`,
    );
  }
  if (body.length < MIN_CONTENT_CHARS) {
    throw new Error(
      `Fetched page too short (${body.length} chars) at ${finalKey}`,
    );
  }

  const fetchedAt = new Date().toISOString();
  const hash = createHash('sha256').update(finalKey).digest('hex').slice(0, 16);
  const fileName = `${hash}.md`;
  const filePath = path.join(sourcesDir, fileName);
  const document = [
    '---',
    `requestedUrl: ${JSON.stringify(requestedKey)}`,
    `finalUrl: ${JSON.stringify(finalKey)}`,
    `title: ${JSON.stringify(title)}`,
    `fetchedAt: ${JSON.stringify(fetchedAt)}`,
    '---',
    '',
    body,
    '',
  ].join('\n');

  await writeFileAtomic(filePath, document);

  const lineCount = document.split('\n').length;
  const entry: SourceIndexEntry = {
    hash,
    file: fileName,
    requestedUrl: requestedKey,
    finalUrl: finalKey,
    title,
    fetchedAt,
    lineCount,
  };
  await updateSourceIndex(sourcesDir, {
    [requestedKey]: entry,
    [finalKey]: entry,
  });

  return {
    requestedUrl: requestedKey,
    finalUrl: finalKey,
    title,
    path: filePath,
    lineCount,
    headings: extractMarkdownHeadings(document),
    cached: false,
  };
}

export type FetchSourceBatchItem =
  | ({ ok: true } & FetchedSourceSummary)
  | { ok: false; requestedUrl: string; error: string; blockedHost?: string };

export async function fetchSources(
  rawUrls: string[],
  options: FetchSourceOptions = {},
): Promise<FetchSourceBatchItem[]> {
  const settled = await Promise.allSettled(
    rawUrls.map((url) => fetchSource(url, options)),
  );
  return settled.map((result, index) => {
    const requestedUrl = rawUrls[index] ?? '';
    if (result.status === 'fulfilled') {
      return { ok: true, ...result.value };
    }
    const blockedHost =
      result.reason instanceof BotWallError && !result.reason.known
        ? result.reason.host
        : undefined;
    return {
      ok: false,
      requestedUrl,
      error:
        result.reason instanceof Error
          ? result.reason.message
          : String(result.reason),
      ...(blockedHost ? { blockedHost } : {}),
    };
  });
}

// Resolves a Wikidata QID's Russian Wikipedia URL via Wikidata's wbgetentities API.
export async function resolveRussianWikipediaUrl(
  qid: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | undefined> {
  const apiUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid)}&props=sitelinks&sitefilter=ruwiki&format=json`;
  await paceWikipedia(apiUrl);
  const response = await fetchImpl(apiUrl, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) return undefined;
  const json = (await response.json()) as {
    entities?: Record<string, { sitelinks?: { ruwiki?: { title?: string } } }>;
  };
  const title = json.entities?.[qid]?.sitelinks?.ruwiki?.title;
  if (!title) return undefined;
  return `https://ru.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`;
}
