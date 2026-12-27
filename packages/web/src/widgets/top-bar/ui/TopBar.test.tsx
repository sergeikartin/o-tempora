import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import type { TimelineFilters } from '../../../features/filter-timeline';
import {
  CONFLICTS_MILESTONES_FILTER_VALUES,
  MACRO_REGIONS,
} from '../../../shared/config';
import {
  buildActiveFilters,
  EMPTY_FILTER_SELECTION,
  type TimelineFilterSelection,
} from '../../../shared/lib/entity';
import { OCCUPATION_DOMAINS } from '../../../shared/types';
import { TopBar } from './TopBar';

afterEach(cleanup);

type TopBarProps = Parameters<typeof TopBar>[0];

function makeFilters(
  overrides: {
    selection?: Partial<TimelineFilterSelection>;
    toggleDomain?: TimelineFilters['toggleDomain'];
    toggleRegion?: TimelineFilters['toggleRegion'];
    toggleMacroRegion?: TimelineFilters['toggleMacroRegion'];
    toggleConflictsMilestonesValue?: TimelineFilters['toggleConflictsMilestonesValue'];
    clearAll?: TimelineFilters['clearAll'];
  } = {},
): TimelineFilters {
  const selection: TimelineFilterSelection = {
    ...EMPTY_FILTER_SELECTION,
    ...overrides.selection,
  };
  return {
    selection,
    activeCount:
      selection.selectedDomains.length +
      selection.selectedRegions.length +
      selection.selectedConflictsMilestonesValues.length,
    toggleDomain: overrides.toggleDomain ?? vi.fn(),
    toggleRegion: overrides.toggleRegion ?? vi.fn(),
    toggleMacroRegion: overrides.toggleMacroRegion ?? vi.fn(),
    toggleConflictsMilestonesValue:
      overrides.toggleConflictsMilestonesValue ?? vi.fn(),
    clearAll: overrides.clearAll ?? vi.fn(),
    toActiveFilters: (pinnedSlug) => buildActiveFilters(selection, pinnedSlug),
  };
}

function renderTopBar(overrides: Partial<TopBarProps> = {}) {
  return render(
    <TopBar
      searchQuery=""
      onSearchQueryChange={vi.fn()}
      searchResults={[]}
      onSelectSearchResult={vi.fn()}
      filters={makeFilters()}
      onOpenHelp={vi.fn()}
      switchLanguageHref="/ru/timeline/"
      {...overrides}
    />,
  );
}

function openFilters(view: ReturnType<typeof renderTopBar>) {
  fireEvent.click(view.getByRole('button', { name: /^Filters/ }));
  return view.getByRole('dialog', { name: 'Filters' });
}

test('Search, Filters, Help and the language link are reachable with no Detail Level control', () => {
  const { getByRole, queryByRole } = renderTopBar();

  expect(
    getByRole('combobox', { name: 'Search people, conflicts, milestones' }),
  ).toBeTruthy();
  expect(queryByRole('button', { name: /^Detail Level/ })).toBeNull();
  expect(getByRole('button', { name: 'Filters' })).toBeTruthy();
  expect(getByRole('button', { name: 'Help & About' })).toBeTruthy();
  expect(getByRole('link', { name: 'RU — Русский' }).getAttribute('href')).toBe(
    '/ru/timeline/',
  );
  expect(getByRole('navigation', { name: 'Language' }).textContent).toBe(
    'EN/RU',
  );
});

test('omitting filters or onOpenHelp hides those buttons', () => {
  const { queryByRole } = renderTopBar({
    filters: undefined,
    onOpenHelp: undefined,
  });

  expect(queryByRole('button', { name: /^Filters/ })).toBeNull();
  expect(queryByRole('button', { name: 'Help & About' })).toBeNull();
});

test('the Help button calls onOpenHelp', () => {
  const onOpenHelp = vi.fn();
  const { getByRole } = renderTopBar({ onOpenHelp });

  fireEvent.click(getByRole('button', { name: 'Help & About' }));

  expect(onOpenHelp).toHaveBeenCalledTimes(1);
});

test('the filter groups stay out of the bar until the Filters button is pressed', () => {
  const view = renderTopBar();

  expect(view.queryByRole('dialog')).toBeNull();
  expect(view.queryByLabelText('Filter by Arts')).toBeNull();
  const button = view.getByRole('button', { name: 'Filters' });
  expect(button.getAttribute('aria-expanded')).toBe('false');

  openFilters(view);

  expect(button.getAttribute('aria-expanded')).toBe('true');
});

test('the Filters button shows the number of active filters across all three groups', () => {
  const none = renderTopBar();
  expect(none.container.textContent).not.toMatch(/Filters\d/);
  cleanup();

  const { getByRole } = renderTopBar({
    filters: makeFilters({
      selection: {
        selectedDomains: ['arts', 'sports'],
        selectedRegions: ['western-asia'],
        selectedConflictsMilestonesValues: ['conflicts'],
      },
    }),
  });

  const button = getByRole('button', { name: 'Filters, 4 active' });
  expect(button.textContent).toBe('Filters4');
});

test('the panel renders one Occupation Domain pill per OccupationDomain', () => {
  const view = renderTopBar();
  const panel = openFilters(view);

  const section = view
    .getByRole('heading', { name: 'Occupation' })
    .closest('section');
  expect(section?.querySelectorAll('li')).toHaveLength(
    OCCUPATION_DOMAINS.length,
  );
  expect(section?.textContent).toContain('Science & Technology');
  expect(panel.contains(section)).toBe(true);
});

test('the panel renders 5 collapsed macro-regions by default and expands to reveal subregions', () => {
  const view = renderTopBar();
  openFilters(view);

  const section = view
    .getByRole('heading', { name: 'Region' })
    .closest('section');
  expect(section?.querySelectorAll('li')).toHaveLength(MACRO_REGIONS.length);
  expect(section?.textContent).toContain('Europe');
  expect(view.queryByLabelText('Filter by Western Asia')).toBeNull();

  fireEvent.click(view.getByLabelText('Show subregions of Asia'));
  expect(view.getByLabelText('Filter by Western Asia')).toBeTruthy();
});

test('Clear all appears in the Filters header only when filters are active and calls clearAll', () => {
  const clearAll = vi.fn();
  const emptyView = renderTopBar({ filters: makeFilters({ clearAll }) });
  openFilters(emptyView);
  expect(emptyView.queryByRole('button', { name: 'Clear all' })).toBeNull();
  cleanup();

  const activeView = renderTopBar({
    filters: makeFilters({
      selection: { selectedDomains: ['arts'] },
      clearAll,
    }),
  });
  const panel = openFilters(activeView);
  const clearButton = activeView.getByRole('button', { name: 'Clear all' });
  expect(panel.contains(clearButton)).toBe(true);

  fireEvent.click(clearButton);
  expect(clearAll).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(
    activeView.getByLabelText('Close filters'),
  );
});

test('the panel renders Conflicts & Milestones with one pill per filter value, none pressed by default', () => {
  const view = renderTopBar();
  openFilters(view);

  const section = view
    .getByRole('heading', { name: 'Conflicts & Milestones' })
    .closest('section');
  expect(section?.querySelectorAll('li')).toHaveLength(
    CONFLICTS_MILESTONES_FILTER_VALUES.length,
  );
  expect(
    view.getByLabelText('Filter by Conflicts').getAttribute('aria-pressed'),
  ).toBe('false');
});

test('pills in the panel call their toggle handlers', () => {
  const toggleDomain = vi.fn();
  const toggleRegion = vi.fn();
  const toggleMacroRegion = vi.fn();
  const toggleConflictsMilestonesValue = vi.fn();
  const view = renderTopBar({
    filters: makeFilters({
      toggleDomain,
      toggleRegion,
      toggleMacroRegion,
      toggleConflictsMilestonesValue,
    }),
  });
  openFilters(view);

  fireEvent.click(view.getByLabelText('Filter by Arts'));
  fireEvent.click(view.getByLabelText('Filter by Europe'));
  fireEvent.click(view.getByLabelText('Show subregions of Asia'));
  fireEvent.click(view.getByLabelText('Filter by Western Asia'));
  fireEvent.click(view.getByLabelText('Filter by Society & Culture'));
  fireEvent.click(view.getByLabelText('Filter by Conflicts'));

  expect(toggleDomain).toHaveBeenCalledWith('arts');
  expect(toggleMacroRegion).toHaveBeenCalledWith('europe');
  expect(toggleRegion).toHaveBeenCalledWith('western-asia');
  expect(toggleConflictsMilestonesValue).toHaveBeenNthCalledWith(
    1,
    'social-culture',
  );
  expect(toggleConflictsMilestonesValue).toHaveBeenNthCalledWith(
    2,
    'conflicts',
  );
});

test('opening the panel moves focus inside and Escape closes it', () => {
  const view = renderTopBar();
  const panel = openFilters(view);

  expect(panel.contains(document.activeElement)).toBe(true);

  fireEvent.keyDown(document, { key: 'Escape' });

  expect(view.queryByRole('dialog')).toBeNull();
});

test('Tab wraps inside the open panel instead of leaving it', () => {
  const view = renderTopBar();
  const panel = openFilters(view);
  const focusable = panel.querySelectorAll<HTMLElement>('button');
  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  last?.focus();
  fireEvent.keyDown(document, { key: 'Tab' });
  expect(document.activeElement).toBe(first);

  first?.focus();
  fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(last);
});

test('the Help button and Filters close button hide decorative glyphs from assistive technology', () => {
  const view = renderTopBar();
  const helpButton = view.getByRole('button', { name: 'Help & About' });
  expect(helpButton.getAttribute('title')).toBe('Help & About');
  expect(helpButton.querySelector('[aria-hidden="true"]')?.textContent).toBe(
    '?',
  );

  openFilters(view);
  const closeButton = view.getByLabelText('Close filters');
  expect(closeButton.querySelector('[aria-hidden="true"]')?.textContent).toBe(
    '×',
  );
});

test('the close button and the backdrop each close the panel', () => {
  const view = renderTopBar();

  openFilters(view);
  fireEvent.click(view.getByLabelText('Close filters'));
  expect(view.queryByRole('dialog')).toBeNull();

  openFilters(view);
  fireEvent.click(view.getByLabelText('Close'));
  expect(view.queryByRole('dialog')).toBeNull();
});
