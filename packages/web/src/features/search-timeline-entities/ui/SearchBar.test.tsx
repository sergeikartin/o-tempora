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

test('ArrowDown then Enter selects the first result', () => {
  const onSelectResult = vi.fn();
  const { getByRole } = render(
    <SearchBar
      query="ar"
      onQueryChange={vi.fn()}
      results={results}
      onSelectResult={onSelectResult}
    />,
  );

  const input = getByRole('combobox');
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });

  expect(onSelectResult).toHaveBeenCalledWith(results[0]);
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
