import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { overwriteGetLocale } from '../../../shared/paraglide/runtime.js';
import type { SearchResult } from '../model/useTimelineSearch';
import { SearchBar } from './SearchBar';

afterEach(() => {
  cleanup();
  overwriteGetLocale(() => 'en');
});

const results: SearchResult[] = [
  {
    id: 'Q868',
    slug: 'aristotle',
    entityType: 'person',
    name: 'Aristotle',
    fameScore: 90,
    hasProfile: true,
  },
  {
    id: 'Q8214',
    slug: 'korean-war',
    entityType: 'conflict',
    name: 'Korean War',
    fameScore: 85,
  },
];

test('renders no dropdown when the query is empty', () => {
  const { queryByRole } = render(
    <SearchBar
      query=""
      onQueryChange={vi.fn()}
      results={[]}
      onSelectResult={vi.fn()}
    />,
  );
  expect(queryByRole('listbox')).toBeNull();
});

test('shows a "no matches" row when the query has no results', () => {
  const { getByText } = render(
    <SearchBar
      query="zzz"
      onQueryChange={vi.fn()}
      results={[]}
      onSelectResult={vi.fn()}
    />,
  );
  expect(getByText('No matches')).toBeTruthy();
});

test('renders a subtle Profile badge only on curated Profile results (EN & RU)', () => {
  const { getAllByRole } = render(
    <SearchBar
      query="ar"
      onQueryChange={vi.fn()}
      results={results}
      onSelectResult={vi.fn()}
    />,
  );
  const options = getAllByRole('option');
  expect(options).toHaveLength(2);
  expect(options[0]?.textContent).toContain('Profile');
  expect(options[1]?.textContent).not.toContain('Profile');

  cleanup();
  overwriteGetLocale(() => 'ru');
  const ru = render(
    <SearchBar
      query="ar"
      onQueryChange={vi.fn()}
      results={results}
      onSelectResult={vi.fn()}
    />,
  );
  const ruOptions = ru.getAllByRole('option');
  expect(ruOptions[0]?.textContent).toContain('Профиль');
  expect(ruOptions[1]?.textContent).not.toContain('Профиль');
});

test('calls onFocus when the input is focused so callers can lazily load extended data', () => {
  const onFocus = vi.fn();
  const { getByRole } = render(
    <SearchBar
      query=""
      onQueryChange={vi.fn()}
      results={[]}
      onSelectResult={vi.fn()}
      onFocus={onFocus}
      variant="prominent"
    />,
  );

  fireEvent.focus(getByRole('combobox'));
  expect(onFocus).toHaveBeenCalledTimes(1);
});

test('clicking a result calls onSelectResult and clears the query', () => {
  const onSelectResult = vi.fn();
  const onQueryChange = vi.fn();
  const { getAllByRole } = render(
    <SearchBar
      query="ar"
      onQueryChange={onQueryChange}
      results={results}
      onSelectResult={onSelectResult}
    />,
  );

  fireEvent.click(
    getAllByRole('option')[1]?.querySelector('button') as HTMLElement,
  );

  expect(onSelectResult).toHaveBeenCalledWith(results[1]);
  expect(onQueryChange).toHaveBeenCalledWith('');
});

test('pre-highlights the first result so Enter selects it immediately, and ArrowDown/ArrowUp cycle results', () => {
  const onSelectResult = vi.fn();
  const { getByRole, getAllByRole } = render(
    <SearchBar
      query="ar"
      onQueryChange={vi.fn()}
      results={results}
      onSelectResult={onSelectResult}
    />,
  );

  const input = getByRole('combobox');
  const options = getAllByRole('option');
  expect(options[0]?.getAttribute('aria-selected')).toBe('true');
  expect(options[1]?.getAttribute('aria-selected')).toBe('false');
  expect(input.getAttribute('aria-activedescendant')).toBe(
    options[0]?.getAttribute('id'),
  );

  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onSelectResult).toHaveBeenCalledWith(results[0]);

  onSelectResult.mockClear();
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  expect(options[1]?.getAttribute('aria-selected')).toBe('true');
  fireEvent.keyDown(input, { key: 'ArrowUp' });
  expect(options[0]?.getAttribute('aria-selected')).toBe('true');

  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onSelectResult).toHaveBeenCalledWith(results[1]);
});

test('dismisses the dropdown on outside pointerdown or blur outside, and reopens on focus or input', () => {
  const { getByRole, queryByRole } = render(
    <div>
      <SearchBar
        query="ar"
        onQueryChange={vi.fn()}
        results={results}
        onSelectResult={vi.fn()}
      />
      <button type="button">Outside</button>
    </div>,
  );

  const input = getByRole('combobox');
  const outside = getByRole('button', { name: 'Outside' });
  expect(queryByRole('listbox')).toBeTruthy();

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

test('shows a clear button when query is non-empty, clears the query and returns focus to input (EN & RU)', () => {
  const onQueryChange = vi.fn();
  const { queryByRole, rerender, getByRole } = render(
    <SearchBar
      query=""
      onQueryChange={onQueryChange}
      results={[]}
      onSelectResult={vi.fn()}
    />,
  );
  expect(queryByRole('button', { name: 'Clear search' })).toBeNull();

  rerender(
    <SearchBar
      query="ar"
      onQueryChange={onQueryChange}
      results={results}
      onSelectResult={vi.fn()}
    />,
  );
  const clearButton = getByRole('button', { name: 'Clear search' });
  expect(clearButton.querySelector('[aria-hidden="true"]')?.textContent).toBe(
    '×',
  );
  fireEvent.click(clearButton);
  expect(onQueryChange).toHaveBeenCalledWith('');
  expect(document.activeElement).toBe(getByRole('combobox'));

  cleanup();
  overwriteGetLocale(() => 'ru');
  const ru = render(
    <SearchBar
      query="ар"
      onQueryChange={vi.fn()}
      results={results}
      onSelectResult={vi.fn()}
    />,
  );
  expect(ru.getByRole('button', { name: 'Очистить поиск' })).toBeTruthy();
});

test('Escape clears the query without selecting anything', () => {
  const onQueryChange = vi.fn();
  const onSelectResult = vi.fn();
  const { getByRole } = render(
    <SearchBar
      query="ar"
      onQueryChange={onQueryChange}
      results={results}
      onSelectResult={onSelectResult}
    />,
  );

  fireEvent.keyDown(getByRole('combobox'), { key: 'Escape' });

  expect(onQueryChange).toHaveBeenCalledWith('');
  expect(onSelectResult).not.toHaveBeenCalled();
});

test('bolds the matched substring within a result name', () => {
  const { getByText } = render(
    <SearchBar
      query="ar"
      onQueryChange={vi.fn()}
      results={results}
      onSelectResult={vi.fn()}
    />,
  );
  const strong = getByText('Ar', { selector: 'strong' });
  expect(strong).toBeTruthy();
});
