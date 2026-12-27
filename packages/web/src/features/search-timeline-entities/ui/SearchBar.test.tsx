import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  createMemoryDatasetLoader,
  type LocaleDatasets,
} from '../../../shared/api';
import * as routes from '../../../shared/config';
import * as trackEventModule from '../../../shared/lib/track-event';
import { overwriteGetLocale } from '../../../shared/paraglide/runtime.js';
import type { Conflict, Person } from '../../../shared/types';
import { SearchBar } from './SearchBar';

let navigateTo: ReturnType<typeof vi.spyOn>;
let trackEvent: ReturnType<typeof vi.spyOn>;

const aristotle: Person = {
  id: 'Q868',
  slug: 'aristotle',
  name: 'Aristotle',
  lifespan: { start: { year: -383 }, end: { year: -321 } },
  occupationDomain: 'humanities',
  regionTags: ['southern-europe'],
  fameScore: 90,
  tagline: 'Ancient Greek philosopher',
  hasProfile: true,
};

const koreanWar: Conflict = {
  id: 'Q8214',
  slug: 'korean-war',
  name: 'Korean War',
  period: { start: { year: 1950 }, end: { year: 1953 } },
  regionTags: ['eastern-asia'],
  fameScore: 85,
  tagline: 'Armed conflict on the Korean Peninsula',
};

const coreData: LocaleDatasets = {
  people: [aristotle],
  conflicts: [],
  milestones: [],
};

const extendedData: LocaleDatasets = {
  people: [],
  conflicts: [koreanWar],
  milestones: [],
};

function makeLoader() {
  return createMemoryDatasetLoader({
    core: coreData,
    extended: extendedData,
    waitForRequest: true,
  });
}

beforeEach(() => {
  navigateTo = vi.spyOn(routes, 'navigateTo').mockImplementation(() => {});
  trackEvent = vi
    .spyOn(trackEventModule, 'trackEvent')
    .mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  overwriteGetLocale(() => 'en');
  vi.restoreAllMocks();
});

test('stays dataset-free on mount, loads lazily on focus, and renders no dropdown while empty', () => {
  const loader = makeLoader();
  const loadCoreSpy = vi.spyOn(loader, 'loadCore');
  const requestExtendedSpy = vi.spyOn(loader, 'requestExtended');

  const { getByRole, queryByRole } = render(
    <SearchBar datasetLoader={loader} variant="prominent" />,
  );

  expect(queryByRole('listbox')).toBeNull();
  expect(loadCoreSpy).not.toHaveBeenCalled();
  expect(requestExtendedSpy).not.toHaveBeenCalled();

  fireEvent.focus(getByRole('combobox'));
  expect(loadCoreSpy).toHaveBeenCalledTimes(1);
  expect(requestExtendedSpy).toHaveBeenCalledTimes(1);
});

test('shows a loading status while extended data is pending, then renders results or "No matches"', async () => {
  let resolveExtended!: (data: LocaleDatasets) => void;
  const loader = createMemoryDatasetLoader({
    core: coreData,
    extended: new Promise<LocaleDatasets>((resolve) => {
      resolveExtended = resolve;
    }),
    waitForRequest: true,
  });

  const { getByRole, findByText, queryByText } = render(
    <SearchBar datasetLoader={loader} />,
  );

  const input = getByRole('combobox');
  fireEvent.change(input, { target: { value: 'zzz' } });
  expect(await findByText(/Loading/i)).toBeTruthy();

  await act(async () => {
    resolveExtended(extendedData);
  });

  expect(await findByText('No matches')).toBeTruthy();
  expect(queryByText(/Loading/i)).toBeNull();
});

test('retries loading after a failure on clear+type or re-focus', async () => {
  let coreAttempts = 0;
  const loader = createMemoryDatasetLoader({
    core: () => {
      coreAttempts += 1;
      if (coreAttempts === 1) return Promise.reject(new Error('offline'));
      return coreData;
    },
    extended: extendedData,
    waitForRequest: true,
  });

  const { getByRole, findByText, findByRole } = render(
    <SearchBar datasetLoader={loader} />,
  );

  const input = getByRole('combobox');
  fireEvent.change(input, { target: { value: 'Aristotle' } });
  expect(await findByText(/Search is unavailable/i)).toBeTruthy();

  // Clear and re-type triggers a fresh attempt
  fireEvent.change(input, { target: { value: '' } });
  fireEvent.change(input, { target: { value: 'Aristotle' } });
  expect(await findByRole('option', { name: /Aristotle/i })).toBeTruthy();
  expect(coreAttempts).toBe(2);

  // Re-focusing while failed also retries directly
  cleanup();
  let extendedAttempts = 0;
  const extendedFailLoader = createMemoryDatasetLoader({
    core: coreData,
    extended: () => {
      extendedAttempts += 1;
      if (extendedAttempts === 1) return Promise.reject(new Error('offline'));
      return extendedData;
    },
    waitForRequest: true,
  });
  const second = render(<SearchBar datasetLoader={extendedFailLoader} />);
  const secondInput = second.getByRole('combobox');
  fireEvent.change(secondInput, { target: { value: 'Korean' } });
  expect(await second.findByText(/Search is unavailable/i)).toBeTruthy();

  fireEvent.focus(secondInput);
  expect(
    await second.findByRole('option', { name: /Korean War/i }),
  ).toBeTruthy();
  expect(extendedAttempts).toBe(2);
});

test('renders a subtle Profile badge only on curated Profile results (EN & RU) and bolds the matched substring', async () => {
  const { getByRole, findAllByRole, getByText } = render(
    <SearchBar datasetLoader={makeLoader()} />,
  );

  fireEvent.change(getByRole('combobox'), { target: { value: 'ar' } });
  const options = await findAllByRole('option');
  expect(options).toHaveLength(2);
  expect(options[0]?.textContent).toContain('Profile');
  expect(options[1]?.textContent).not.toContain('Profile');
  expect(getByText('Ar', { selector: 'strong' })).toBeTruthy();

  cleanup();
  overwriteGetLocale(() => 'ru');
  const ru = render(<SearchBar datasetLoader={makeLoader()} />);
  fireEvent.change(ru.getByRole('combobox'), { target: { value: 'ar' } });
  const ruOptions = await ru.findAllByRole('option');
  expect(ruOptions[0]?.textContent).toContain('Профиль');
  expect(ruOptions[1]?.textContent).not.toContain('Профиль');
});

test('clicking a result tracks search_jump, routes to Profile or Overview page, and clears the query', async () => {
  const { getByRole, findAllByRole } = render(
    <SearchBar datasetLoader={makeLoader()} />,
  );

  const input = getByRole('combobox') as HTMLInputElement;
  fireEvent.change(input, { target: { value: 'ar' } });
  const options = await findAllByRole('option');

  fireEvent.click(options[1]?.querySelector('button') as HTMLElement);
  expect(trackEvent).toHaveBeenLastCalledWith('search_jump', {
    entityType: 'conflict',
  });
  expect(navigateTo).toHaveBeenLastCalledWith('/entry/?s=korean-war');
  expect(input.value).toBe('');

  fireEvent.change(input, { target: { value: 'ar' } });
  const nextOptions = await findAllByRole('option');
  fireEvent.click(nextOptions[0]?.querySelector('button') as HTMLElement);
  expect(trackEvent).toHaveBeenLastCalledWith('search_jump', {
    entityType: 'person',
  });
  expect(navigateTo).toHaveBeenLastCalledWith('/aristotle/');
});

test('pre-highlights the first result so Enter selects it immediately, and ArrowDown/ArrowUp cycle results', async () => {
  const { getByRole, findAllByRole } = render(
    <SearchBar datasetLoader={makeLoader()} />,
  );

  const input = getByRole('combobox');
  fireEvent.change(input, { target: { value: 'ar' } });
  const options = await findAllByRole('option');

  expect(options[0]?.getAttribute('aria-selected')).toBe('true');
  expect(options[1]?.getAttribute('aria-selected')).toBe('false');
  expect(input.getAttribute('aria-activedescendant')).toBe(
    options[0]?.getAttribute('id'),
  );

  fireEvent.keyDown(input, { key: 'ArrowDown' });
  expect(options[1]?.getAttribute('aria-selected')).toBe('true');
  fireEvent.keyDown(input, { key: 'ArrowUp' });
  expect(options[0]?.getAttribute('aria-selected')).toBe('true');

  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(navigateTo).toHaveBeenCalledWith('/entry/?s=korean-war');
});

test('dismisses the dropdown on outside pointerdown or blur outside, and reopens on focus or input', async () => {
  const { getByRole, findByRole, queryByRole } = render(
    <div>
      <SearchBar datasetLoader={makeLoader()} />
      <button type="button">Outside</button>
    </div>,
  );

  const input = getByRole('combobox');
  const outside = getByRole('button', { name: 'Outside' });
  fireEvent.change(input, { target: { value: 'ar' } });
  expect(await findByRole('listbox')).toBeTruthy();

  fireEvent.pointerDown(outside);
  expect(queryByRole('listbox')).toBeNull();
  expect(input.getAttribute('aria-expanded')).toBe('false');

  fireEvent.focus(input);
  expect(queryByRole('listbox')).toBeTruthy();
  expect(input.getAttribute('aria-expanded')).toBe('true');

  // Moving focus to the clear button inside the container keeps the dropdown open
  const clearButton = getByRole('button', { name: 'Clear search' });
  fireEvent.focusOut(input, { relatedTarget: clearButton });
  expect(queryByRole('listbox')).toBeTruthy();

  // Moving focus outside the container dismisses the dropdown
  fireEvent.focusOut(clearButton, { relatedTarget: outside });
  expect(queryByRole('listbox')).toBeNull();

  // Typing reopens the dropdown
  fireEvent.change(input, { target: { value: 'ari' } });
  expect(queryByRole('listbox')).toBeTruthy();
});

test('shows a clear button when query is non-empty, clears the query and returns focus to input (EN & RU)', async () => {
  const { queryByRole, getByRole, findByRole } = render(
    <SearchBar datasetLoader={makeLoader()} />,
  );
  const input = getByRole('combobox') as HTMLInputElement;
  expect(queryByRole('button', { name: 'Clear search' })).toBeNull();

  fireEvent.change(input, { target: { value: 'ar' } });
  await findByRole('listbox');
  const clearButton = getByRole('button', { name: 'Clear search' });
  expect(clearButton.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
  fireEvent.click(clearButton);
  expect(input.value).toBe('');
  expect(document.activeElement).toBe(input);

  cleanup();
  overwriteGetLocale(() => 'ru');
  const ru = render(<SearchBar datasetLoader={makeLoader()} />);
  fireEvent.change(ru.getByRole('combobox'), { target: { value: 'ар' } });
  await waitFor(() =>
    expect(ru.getByRole('button', { name: 'Очистить поиск' })).toBeTruthy(),
  );
});

test('Escape clears the query without navigating', async () => {
  const { getByRole, findAllByRole } = render(
    <SearchBar datasetLoader={makeLoader()} />,
  );

  const input = getByRole('combobox') as HTMLInputElement;
  fireEvent.change(input, { target: { value: 'ar' } });
  await findAllByRole('option');

  fireEvent.keyDown(input, { key: 'Escape' });

  expect(input.value).toBe('');
  expect(navigateTo).not.toHaveBeenCalled();
});
