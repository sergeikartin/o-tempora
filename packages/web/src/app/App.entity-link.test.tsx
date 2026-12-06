import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Person } from '../shared/types';
import type { LocaleDatasets } from './locale-datasets';

function person(
  id: string,
  fameScore: number,
  name = id,
  lifespan: Person['lifespan'] = { start: { year: 1800 }, end: { year: 1850 } },
): Person {
  return {
    id,
    slug: `slug-of-${id}`,
    name,
    lifespan,
    occupationDomain: 'institutions',
    regionTags: [],
    fameScore,
    tagline: `tagline of ${id}`,
  };
}

const empty = { conflicts: [], milestones: [] };
const base: LocaleDatasets = {
  people: [
    person('mainstream', 95),
    person('second', 92, 'second', {
      start: { year: 1820 },
      end: { year: 1855 },
    }),
    person('third', 93, 'third', {
      start: { year: 1830 },
      end: { year: 1845 },
    }),
    person('fourth', 94, 'fourth', {
      start: { year: 1810 },
      end: { year: 1840 },
    }),
    person('fifth', 96, 'fifth', {
      start: { year: 1760 },
      end: { year: 1790 },
    }),
    person('modest', 89, 'modest', {
      start: { year: 1805 },
      end: { year: 1845 },
    }),
  ],
  ...empty,
};
const maryShelley = {
  ...person('shelley', 79.460514, 'Mary Shelley'),
  slug: 'mary-shelley',
  hasProfile: true as const,
};
const yearWithoutASummer = {
  id: 'ywas',
  slug: 'year-without-a-summer',
  name: 'Year Without a Summer',
  at: { year: 1816 },
  category: 'environment-geology' as const,
  regionTags: [],
  fameScore: 72,
  tagline: '1816 volcanic winter',
};
const shelleyProfile = {
  overview: 'Mary Shelley overview',
  keyMoments: [],
  interestingFacts: [],
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Mary_Shelley',
  connections: [
    {
      slug: 'year-without-a-summer',
      name: 'Year Without a Summer',
      reason: '1816 volcanic winter',
      lane: 'milestones' as const,
    },
  ],
};
const extended: LocaleDatasets = {
  people: [person('level3', 86), person('level4', 81), maryShelley],
  conflicts: [],
  milestones: [yearWithoutASummer],
};

// Fresh module graph per test: the real module's extended promise resolves
// once and stays resolved, which would leak progressive-loading state between
// tests.
async function renderApp({ delayOnDemand = false } = {}) {
  vi.resetModules();
  const requestExtendedLoad = vi.fn();
  let resolveExtended: () => void = () => {};
  vi.doMock('./locale-datasets', () => ({
    localeDatasetsPromise: Promise.resolve(base),
    extendedDatasetPromise: new Promise((resolve) => {
      resolveExtended = () => resolve(extended);
    }),
    requestExtendedLoad: () => {
      requestExtendedLoad();
      if (!delayOnDemand) resolveExtended();
    },
  }));
  const rtl = await import('@testing-library/react');
  const { App } = await import('./App');
  let view!: ReturnType<typeof rtl.render>;
  await act(async () => {
    view = rtl.render(<App />);
  });
  return {
    ...view,
    rtl,
    requestExtendedLoad,
    resolveExtended,
  };
}

function panelText(container: HTMLElement) {
  return (
    Array.from(container.querySelectorAll('aside'))
      .filter((aside) => !aside.hasAttribute('inert'))
      .map((aside) => aside.textContent)
      .join(' ') ?? ''
  );
}

function isLevelSelected(container: HTMLElement, label: string) {
  const trigger = container.querySelector(
    'fieldset[aria-label="Detail Level"] > button',
  );
  return trigger?.textContent?.includes(label) ?? false;
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  vi.doUnmock('./locale-datasets');
  vi.unstubAllGlobals();
});

test('a search requests extended marks, shows results without level badges, and opens without raising Detail Level', async () => {
  const { container, rtl, requestExtendedLoad, resolveExtended } =
    await renderApp({ delayOnDemand: true });
  const view = rtl.within(container);
  expect(requestExtendedLoad).not.toHaveBeenCalled();

  rtl.fireEvent.change(view.getByRole('combobox'), {
    target: { value: 'level4' },
  });
  expect(requestExtendedLoad).toHaveBeenCalled();

  await act(async () => resolveExtended());
  const option = await view.findByRole('option', { name: /level4/i });
  expect(option.textContent).not.toContain('Appears at');
  expect(isLevelSelected(container, 'Mainstream')).toBe(true);

  const search = view.getByRole('combobox');
  rtl.fireEvent.keyDown(search, { key: 'ArrowDown' });
  rtl.fireEvent.keyDown(search, { key: 'Enter' });

  await waitFor(() =>
    expect(panelText(container)).toContain('tagline of level4'),
  );
  expect(isLevelSelected(container, 'Mainstream')).toBe(true);
  expect(window.location.search).toBe('?e=slug-of-level4');
  expect(markOf(container, 'level4')).toBeTruthy();
});

test('opens an entity already loaded in core without loading extended marks', async () => {
  window.history.replaceState(null, '', '/?e=slug-of-mainstream');
  const { container, requestExtendedLoad } = await renderApp();

  await waitFor(() =>
    expect(panelText(container)).toContain('tagline of mainstream'),
  );
  expect(requestExtendedLoad).not.toHaveBeenCalled();
  expect(isLevelSelected(container, 'Mainstream')).toBe(true);
});

test('loads extended marks for an off-level slug without raising Detail Level', async () => {
  window.history.replaceState(null, '', '/?e=slug-of-level4');
  const { container, requestExtendedLoad } = await renderApp();

  await waitFor(() =>
    expect(panelText(container)).toContain('tagline of level4'),
  );
  expect(requestExtendedLoad).toHaveBeenCalled();
  expect(isLevelSelected(container, 'Mainstream')).toBe(true);
  expect(markOf(container, 'level4')).toBeTruthy();
});

test('the landing link loads Mary Shelley and surfaces her Connection without raising Detail Level', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      Promise.resolve({
        ok: url.endsWith('profiles/en/mary-shelley.json'),
        json: async () => shelleyProfile,
      }),
    ),
  );
  window.history.replaceState(null, '', '/timeline/?e=mary-shelley#moment-2');
  const { container, rtl, requestExtendedLoad } = await renderApp();

  await waitFor(() => expect(panelText(container)).toContain('Mary Shelley'));

  expect(isLevelSelected(container, 'Mainstream')).toBe(true);
  expect(requestExtendedLoad).toHaveBeenCalled();
  expect(panelText(container)).not.toContain('Hidden by filters');
  expect(markOf(container, maryShelley.id)).toBeTruthy();
  await waitFor(() =>
    expect(markOf(container, yearWithoutASummer.id)).toBeTruthy(),
  );

  await act(async () => {
    rtl.fireEvent.click(
      container.querySelector('button[aria-label="Close"]') as Element,
    );
  });
  await waitFor(() => {
    expect(
      container.querySelector(`[data-entity-id="${maryShelley.id}"]`),
    ).toBeNull();
    expect(
      container.querySelector(`[data-entity-id="${yearWithoutASummer.id}"]`),
    ).toBeNull();
  });
});

test('Search finds Mary Shelley without a level badge and opens her without raising Detail Level', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      Promise.resolve({
        ok: url.endsWith('profiles/en/mary-shelley.json'),
        json: async () => shelleyProfile,
      }),
    ),
  );
  const { container, rtl } = await renderApp();
  const view = rtl.within(container);
  const search = view.getByRole('combobox');
  rtl.fireEvent.change(search, { target: { value: 'Mary Shelley' } });
  const option = await view.findByRole('option', { name: /Mary Shelley/i });
  expect(option.textContent).not.toContain('Appears at');

  rtl.fireEvent.keyDown(search, { key: 'ArrowDown' });
  rtl.fireEvent.keyDown(search, { key: 'Enter' });

  await waitFor(() => expect(panelText(container)).toContain('Mary Shelley'));
  expect(isLevelSelected(container, 'Mainstream')).toBe(true);
  expect(panelText(container)).not.toContain('Hidden by filters');
  expect(markOf(container, maryShelley.id)).toBeTruthy();
  await waitFor(() =>
    expect(markOf(container, yearWithoutASummer.id)).toBeTruthy(),
  );
});

test('an unknown slug opens the timeline with no panel and drops the slug from the URL', async () => {
  window.history.replaceState(null, '', '/?e=no-such-slug');
  const { container, requestExtendedLoad } = await renderApp();

  await waitFor(() => expect(window.location.search).toBe(''));
  expect(requestExtendedLoad).toHaveBeenCalled();
  expect(panelText(container)).not.toContain('tagline of');
  expect(isLevelSelected(container, 'Mainstream')).toBe(true);
});

test('selecting an entity pushes an entry, Back closes the panel and forward reopens it', async () => {
  const { container, rtl } = await renderApp();
  const lengthBefore = window.history.length;

  const mark = container.querySelector('[data-entity-id="mainstream"]');
  expect(mark).toBeTruthy();
  await act(async () => {
    rtl.fireEvent.click(mark as Element);
  });
  await waitFor(() =>
    expect(panelText(container)).toContain('tagline of mainstream'),
  );
  expect(window.location.search).toBe('?e=slug-of-mainstream');
  expect(window.history.length).toBe(lengthBefore + 1);

  await act(async () => {
    window.history.back();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(window.location.search).toBe('');
  expect(panelText(container)).not.toContain('tagline of');

  await act(async () => {
    window.history.forward();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  await waitFor(() =>
    expect(panelText(container)).toContain('tagline of mainstream'),
  );
});

test('closing the panel replaces the entry instead of adding one', async () => {
  window.history.replaceState(null, '', '/?e=slug-of-mainstream');
  const { container, rtl } = await renderApp();
  await waitFor(() =>
    expect(panelText(container)).toContain('tagline of mainstream'),
  );
  const lengthBefore = window.history.length;

  await act(async () => {
    rtl.fireEvent.click(
      container.querySelector('button[aria-label="Close"]') as Element,
    );
  });

  expect(window.location.search).toBe('');
  expect(window.history.length).toBe(lengthBefore);
});

test('the language switch carries the open entity to the sibling locale', async () => {
  window.history.replaceState(null, '', '/?e=slug-of-mainstream');
  const { container, rtl } = await renderApp();
  await waitFor(() =>
    expect(panelText(container)).toContain('tagline of mainstream'),
  );

  const link = rtl.within(container).getByRole('link', { name: 'Русский' });
  rtl.fireEvent.pointerDown(link);
  rtl.fireEvent.pointerUp(link);

  expect(link.getAttribute('href')).toBe('/ru/timeline/?e=slug-of-mainstream');
  expect(window.location.search).toBe('?e=slug-of-mainstream');
});

test('the language switch has no entity when nothing is open', async () => {
  const { container, rtl } = await renderApp();

  const link = rtl.within(container).getByRole('link', { name: 'Русский' });
  expect(link.getAttribute('href')).toBe('/ru/timeline/');
});

function markOf(container: HTMLElement, id: string) {
  const mark = container.querySelector(`[data-entity-id="${id}"]`);
  expect(mark, `mark of ${id}`).toBeTruthy();
  return mark as Element;
}

test('a link naming several entities opens only the first and rewrites the URL to it', async () => {
  window.history.replaceState(
    null,
    '',
    '/?e=slug-of-mainstream&e=slug-of-second',
  );
  const { container } = await renderApp();

  await waitFor(() =>
    expect(panelText(container)).toContain('tagline of mainstream'),
  );
  expect(panelText(container)).not.toContain('tagline of second');
  expect(window.location.search).toBe('?e=slug-of-mainstream');
});

test('the Selection draws no Span or Overlap Band and offers no comparison', async () => {
  window.history.replaceState(null, '', '/?e=slug-of-mainstream');
  const { container } = await renderApp();

  await waitFor(() =>
    expect(panelText(container)).toContain('tagline of mainstream'),
  );
  expect(container.querySelector('[data-span-band]')).toBeNull();
  expect(container.querySelector('[data-overlap-band]')).toBeNull();
  expect(container.textContent).not.toContain('Add to comparison');
});

test.each([[{}], [{ shiftKey: true }]])(
  'a click (%o) replaces the Selection without adding history',
  async (modifiers) => {
    window.history.replaceState(null, '', '/?e=slug-of-mainstream');
    const { container, rtl } = await renderApp();
    await waitFor(() =>
      expect(panelText(container)).toContain('tagline of mainstream'),
    );
    const lengthBefore = window.history.length;

    await act(async () => {
      rtl.fireEvent.click(markOf(container, 'third'), modifiers);
    });

    await waitFor(() =>
      expect(panelText(container)).toContain('tagline of third'),
    );
    expect(panelText(container)).not.toContain('tagline of mainstream');
    expect(window.location.search).toBe('?e=slug-of-third');
    expect(window.history.length).toBe(lengthBefore);
  },
);

test('lowering Detail Level keeps the active Selection surfaced until closed', async () => {
  window.history.replaceState(null, '', '/?e=slug-of-modest');
  const { container, rtl } = await renderApp();
  await waitFor(() =>
    expect(panelText(container)).toContain('tagline of modest'),
  );
  expect(panelText(container)).not.toContain('Hidden by filters');

  await act(async () => {
    rtl.fireEvent.click(
      container.querySelector(
        'fieldset[aria-label="Detail Level"] > button',
      ) as Element,
    );
  });
  await act(async () => {
    rtl.fireEvent.click(
      rtl.within(container).getByRole('button', { name: /^Legendary/ }),
    );
  });

  expect(panelText(container)).toContain('tagline of modest');
  expect(panelText(container)).not.toContain('Hidden by filters');
  expect(markOf(container, 'modest')).toBeTruthy();

  await act(async () => {
    rtl.fireEvent.click(
      container.querySelector('button[aria-label="Close"]') as Element,
    );
  });
  await waitFor(() =>
    expect(container.querySelector('[data-entity-id="modest"]')).toBeNull(),
  );
});
