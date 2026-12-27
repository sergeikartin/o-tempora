import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  CONFLICTS_MILESTONES_FILTER_LABELS,
  CONFLICTS_MILESTONES_FILTER_VALUES,
  DOMAIN_LABELS,
  MACRO_REGION_LABELS,
  MACRO_REGION_SUBREGIONS,
  MACRO_REGIONS,
  REGION_LABELS,
} from '../../../shared/config';
import * as trackEventModule from '../../../shared/lib/track-event';
import { OCCUPATION_DOMAINS } from '../../../shared/types';
import {
  TimelineFilterSections,
  type TimelineFilters,
  useTimelineFilters,
} from '../index';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderFilterSections() {
  let latest!: TimelineFilters;
  function Harness() {
    const filters = useTimelineFilters();
    latest = filters;
    return <TimelineFilterSections filters={filters} />;
  }
  const view = render(<Harness />);
  return { ...view, getFilters: () => latest };
}

test('renders all three filter groups with 5 collapsed macro-regions unpressed by default', () => {
  const { getByLabelText, queryByLabelText, getFilters } =
    renderFilterSections();

  for (const domain of OCCUPATION_DOMAINS) {
    expect(
      getByLabelText(`Filter by ${DOMAIN_LABELS[domain]}`).getAttribute(
        'aria-pressed',
      ),
    ).toBe('false');
  }
  for (const value of CONFLICTS_MILESTONES_FILTER_VALUES) {
    expect(
      getByLabelText(
        `Filter by ${CONFLICTS_MILESTONES_FILTER_LABELS[value]}`,
      ).getAttribute('aria-pressed'),
    ).toBe('false');
  }
  for (const macroRegion of MACRO_REGIONS) {
    const label = MACRO_REGION_LABELS[macroRegion];
    expect(
      getByLabelText(`Filter by ${label}`).getAttribute('aria-pressed'),
    ).toBe('false');
    expect(
      getByLabelText(`Show subregions of ${label}`).getAttribute(
        'aria-expanded',
      ),
    ).toBe('false');
  }
  expect(queryByLabelText('Filter by Northern Europe')).toBeNull();
  expect(queryByLabelText('Filter by Southern Europe')).toBeNull();
  expect(getFilters().activeCount).toBe(0);
});

test('expanding a macro-region reveals its subregions and toggling one shows partial state', () => {
  const trackEvent = vi.spyOn(trackEventModule, 'trackEvent');
  const { getByLabelText, queryByLabelText, getFilters } =
    renderFilterSections();

  fireEvent.click(getByLabelText('Show subregions of Europe'));

  const collapseButton = getByLabelText('Hide subregions of Europe');
  expect(collapseButton.getAttribute('aria-expanded')).toBe('true');

  for (const region of MACRO_REGION_SUBREGIONS.europe) {
    expect(
      getByLabelText(`Filter by ${REGION_LABELS[region]}`).getAttribute(
        'aria-pressed',
      ),
    ).toBe('false');
  }

  fireEvent.click(getByLabelText('Filter by Northern Europe'));

  expect(
    getByLabelText('Filter by Northern Europe').getAttribute('aria-pressed'),
  ).toBe('true');
  const partialEurope = getByLabelText('Filter by Europe 1/4');
  expect(partialEurope.getAttribute('aria-pressed')).toBe('mixed');
  expect(partialEurope.textContent).toContain('1/4');
  expect(getFilters().activeCount).toBe(1);
  expect(getFilters().selection.selectedRegions).toEqual(['northern-europe']);
  expect(trackEvent).toHaveBeenCalledWith('filter_toggle', {
    filter: 'region',
    value: 'northern-europe',
  });

  // Collapsing hides the subregions while preserving the partial indicator.
  fireEvent.click(collapseButton);
  expect(queryByLabelText('Filter by Northern Europe')).toBeNull();
  expect(
    getByLabelText('Filter by Europe 1/4').getAttribute('aria-pressed'),
  ).toBe('mixed');
});

test('toggling a macro-region selects all of its subregions and toggles them all off when fully selected', () => {
  const trackEvent = vi.spyOn(trackEventModule, 'trackEvent');
  const { getByLabelText, getFilters } = renderFilterSections();

  // Start with a partial selection in Europe; clicking Europe selects all 4.
  fireEvent.click(getByLabelText('Show subregions of Europe'));
  fireEvent.click(getByLabelText('Filter by Southern Europe'));
  fireEvent.click(getByLabelText('Filter by Europe 1/4'));

  expect(
    getByLabelText('Filter by Europe 4/4').getAttribute('aria-pressed'),
  ).toBe('true');
  expect(getByLabelText('Filter by Europe 4/4').textContent).toContain('4/4');
  expect(getFilters().selection.selectedRegions).toEqual(
    expect.arrayContaining([...MACRO_REGION_SUBREGIONS.europe]),
  );
  expect(getFilters().selection.selectedRegions).toHaveLength(
    MACRO_REGION_SUBREGIONS.europe.length,
  );
  expect(trackEvent).toHaveBeenCalledWith('filter_toggle', {
    filter: 'macro_region',
    value: 'europe',
  });

  // Clicking Europe again clears all European subregions.
  fireEvent.click(getByLabelText('Filter by Europe 4/4'));
  expect(getByLabelText('Filter by Europe').getAttribute('aria-pressed')).toBe(
    'false',
  );
  expect(getFilters().selection.selectedRegions).toEqual([]);
  expect(getFilters().activeCount).toBe(0);
});

test('toggling pills across all three groups updates selection, activeCount, aria-pressed, and clearAll resets everything', () => {
  const trackEvent = vi.spyOn(trackEventModule, 'trackEvent');
  const { getByLabelText, getFilters } = renderFilterSections();

  fireEvent.click(getByLabelText('Filter by Arts'));
  fireEvent.click(getByLabelText('Filter by Science & Technology'));
  fireEvent.click(getByLabelText('Filter by Conflicts'));
  fireEvent.click(getByLabelText('Filter by Society & Culture'));
  fireEvent.click(getByLabelText('Show subregions of Europe'));
  fireEvent.click(getByLabelText('Filter by Western Europe'));

  expect(getByLabelText('Filter by Arts').getAttribute('aria-pressed')).toBe(
    'true',
  );
  expect(
    getByLabelText('Filter by Conflicts').getAttribute('aria-pressed'),
  ).toBe('true');
  expect(
    getByLabelText('Filter by Western Europe').getAttribute('aria-pressed'),
  ).toBe('true');
  expect(getFilters().activeCount).toBe(5);
  expect(getFilters().selection).toEqual({
    selectedDomains: ['arts', 'science-technology'],
    selectedRegions: ['western-europe'],
    selectedConflictsMilestonesValues: ['conflicts', 'social-culture'],
  });
  expect(trackEvent).toHaveBeenCalledWith('filter_toggle', {
    filter: 'occupation_domain',
    value: 'arts',
  });
  expect(trackEvent).toHaveBeenCalledWith('filter_toggle', {
    filter: 'conflicts_milestones',
    value: 'conflicts',
  });
  expect(trackEvent).toHaveBeenCalledWith('filter_toggle', {
    filter: 'region',
    value: 'western-europe',
  });

  // Clicking an active pill toggles it back off.
  fireEvent.click(getByLabelText('Filter by Arts'));
  fireEvent.click(getByLabelText('Filter by Conflicts'));

  expect(getByLabelText('Filter by Arts').getAttribute('aria-pressed')).toBe(
    'false',
  );
  expect(
    getByLabelText('Filter by Conflicts').getAttribute('aria-pressed'),
  ).toBe('false');
  expect(getFilters().activeCount).toBe(3);
  expect(getFilters().selection).toEqual({
    selectedDomains: ['science-technology'],
    selectedRegions: ['western-europe'],
    selectedConflictsMilestonesValues: ['social-culture'],
  });

  // clearAll empties all three filter selections.
  act(() => {
    getFilters().clearAll();
  });
  expect(getFilters().activeCount).toBe(0);
  expect(getFilters().selection).toEqual({
    selectedDomains: [],
    selectedRegions: [],
    selectedConflictsMilestonesValues: [],
  });
  expect(trackEvent).toHaveBeenCalledWith('filter_toggle', {
    filter: 'all',
    value: 'clear',
  });
});

test('toActiveFilters combines the current selection with an optional pinnedSlug', () => {
  const { getByLabelText, getFilters } = renderFilterSections();

  fireEvent.click(getByLabelText('Filter by Arts'));
  fireEvent.click(getByLabelText('Show subregions of Asia'));
  fireEvent.click(getByLabelText('Filter by Eastern Asia'));
  fireEvent.click(getByLabelText('Filter by Science & Innovation'));

  expect(getFilters().toActiveFilters('aristotle')).toEqual({
    selectedDomains: ['arts'],
    selectedRegions: ['eastern-asia'],
    selectedConflictsMilestonesValues: ['science-innovation'],
    pinnedSlug: 'aristotle',
  });
});
