// Runs axe-core against the built site (`vite preview`, which mirrors GitHub
// Pages) at the launch viewports in both locales, covering Landing, Global
// Timeline states, Profile Pages, and Overview Pages. Exits non-zero on any
// violation not listed in a11y-baseline.json, so "axe clean" is a pass/fail
// result.
//
// Usage: npm run a11y --workspace packages/web   (builds first)
// Needs a Playwright Chromium: `npx playwright install chromium`.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const baseline = JSON.parse(
  readFileSync(new URL('./a11y-baseline.json', import.meta.url), 'utf8'),
);

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
];
const LOCALE_PREFIXES = ['', '/ru'];
const ENTITY_QUERY = '?e=albert-einstein';

// Grouped by URL so interactive states on the same route (e.g. Timeline
// dialogs) reuse one loaded page instead of reloading from scratch.
const ROUTES = [
  {
    path: '/',
    checks: [
      { name: 'landing' },
      {
        name: 'search open',
        before: async (page, prefix) => {
          const input = page.locator('input[role="combobox"]').first();
          await input.click();
          await input.fill(prefix === '/ru' ? 'Эйнштейн' : 'Einstein');
          await page.waitForSelector('[role="listbox"] [role="option"]');
        },
        after: async (page) => {
          await page.keyboard.press('Escape');
        },
      },
    ],
  },
  {
    path: '/profiles/',
    ready: (page) => page.waitForSelector('main h1'),
    checks: [{ name: 'profiles directory' }],
  },
  {
    path: '/timeline/',
    checks: [
      { name: 'timeline' },
      {
        name: 'filters open',
        before: async (page) => {
          await page.click('button[aria-haspopup="dialog"]');
          await page.waitForSelector('[role="dialog"]');
        },
        after: async (page) => {
          await page.keyboard.press('Escape');
          await page.waitForSelector('[role="dialog"]', { state: 'detached' });
        },
      },
      {
        name: 'help & about open',
        before: async (page) => {
          await page.click('button[aria-keyshortcuts="?"]');
          await page.waitForSelector('[role="dialog"]');
        },
      },
    ],
  },
  {
    path: `/timeline/${ENTITY_QUERY}`,
    ready: (page) => page.waitForSelector('[data-era-banner]'),
    checks: [{ name: 'era lens open' }],
  },
  // Person (span) + Milestone (point) cover both subjectType branches and
  // span/point rendering; Conflict shares the non-person template.
  {
    path: '/leonardo-da-vinci/',
    ready: (page) => page.waitForSelector('main h1'),
    checks: [{ name: 'profile page (person)' }],
  },
  {
    path: '/periodic-table/',
    ready: (page) => page.waitForSelector('main h1'),
    checks: [{ name: 'profile page (milestone)' }],
  },
  {
    path: '/entry/?s=charles-babbage',
    ready: (page) => page.waitForSelector('main h1'),
    checks: [{ name: 'overview page' }],
  },
  {
    path: '/entry/',
    ready: (page) => page.waitForSelector('main h1'),
    checks: [{ name: 'overview missing slug' }],
  },
];

function isBaselined(ruleId, target) {
  return baseline.some(
    (entry) =>
      entry.rule === ruleId && new RegExp(entry.target).test(String(target)),
  );
}

async function runAxe(page) {
  return page.evaluate(async () => {
    const { violations } = await window.axe.run();
    return violations.flatMap((violation) =>
      violation.nodes.map((node) => ({
        rule: violation.id,
        target: node.target.join(' '),
      })),
    );
  });
}

async function runRoute({ context, baseUrl, prefix, viewport, route }) {
  const page = await context.newPage();
  const failures = [];
  let runs = 0;
  try {
    await page.goto(`${baseUrl}${prefix}${route.path}`, {
      waitUntil: 'networkidle',
    });
    await route.ready?.(page);
    await page.evaluate(axeSource);

    for (const check of route.checks) {
      await check.before?.(page, prefix);
      await page.waitForTimeout(400);
      const violations = await runAxe(page);
      runs += 1;
      for (const { rule, target } of violations) {
        if (isBaselined(rule, target)) continue;
        failures.push(
          `${prefix || '/en'} ${viewport.width}px [${check.name}] ${rule}: ${target}`,
        );
      }
      await check.after?.(page);
    }
  } finally {
    await page.close();
  }
  return { failures, runs };
}

const server = await preview({ preview: { port: 4199, strictPort: false } });
const origin = server.resolvedUrls?.local[0];
if (!origin) throw new Error('vite preview reported no local URL');
const baseUrl = origin.replace(/\/$/, '');

const browser = await chromium.launch();
const contexts = [];
const failures = [];
let runs = 0;

try {
  const tasks = [];
  for (const prefix of LOCALE_PREFIXES) {
    for (const viewport of VIEWPORTS) {
      const context = await browser.newContext({
        viewport,
        hasTouch: viewport.width < 800,
        isMobile: viewport.width < 800,
      });
      contexts.push(context);
      for (const route of ROUTES) {
        tasks.push({ context, baseUrl, prefix, viewport, route });
      }
    }
  }

  const results = new Array(tasks.length);
  const concurrency = Math.max(1, Math.min(8, availableParallelism()));
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < tasks.length) {
      const index = nextIndex++;
      results[index] = await runRoute(tasks[index]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, tasks.length) }, worker),
  );
  for (const result of results) {
    runs += result.runs;
    failures.push(...result.failures);
  }
} finally {
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
  await server.close();
}

if (failures.length > 0) {
  console.error(`axe: ${failures.length} new violation(s)\n`);
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`axe: no new violations across ${runs} runs`);
