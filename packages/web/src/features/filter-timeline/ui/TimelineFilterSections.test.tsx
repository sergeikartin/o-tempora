import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  CONFLICTS_MILESTONES_FILTER_LABELS,
  CONFLICTS_MILESTONES_FILTER_VALUES,
  DOMAIN_LABELS,
  REGION_LABELS,
} from '../../../shared/config';
import * as trackEventModule from '../../../shared/lib/track-event';
import { OCCUPATION_DOMAINS, REGIONS } from '../../../shared/types';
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

test('renders all three filter groups with every pill unpressed by default', () => {
  const { getByLabelText, getFilters } = renderFilterSections();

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
  for (const region of REGIONS) {
    expect(
      getByLabelText(`Filter by ${REGION_LABELS[region]}`).getAttribute(
        'aria-pressed',
      ),
    ).toBe('false');
  }
  expect(getFilters().activeCount).toBe(0);
});

test('toggling pills across all three groups updates selection, activeCount, aria-pressed, and analytics', () => {
  const trackEvent = vi.spyOn(trackEventModule, 'trackEvent');
  const { getByLabelText, getFilters } = renderFilterSections();

  fireEvent.click(getByLabelText('Filter by Arts'));
  fireEvent.click(getByLabelText('Filter by Science & Technology'));
  fireEvent.click(getByLabelText('Filter by Conflicts'));
  fireEvent.click(getByLabelText('Filter by Society & Culture'));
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
});

test('toActiveFilters combines the current selection with fameScoreValues and optional surfacedSlugs', () => {
  const { getByLabelText, getFilters } = renderFilterSections();
  const fameScoreValues = { people: 90, conflicts: 85, milestones: 80 };
  const surfacedSlugs = new Set(['aristotle']);

  fireEvent.click(getByLabelText('Filter by Arts'));
  fireEvent.click(getByLabelText('Filter by Eastern Asia'));
  fireEvent.click(getByLabelText('Filter by Science & Innovation'));

  expect(getFilters().toActiveFilters(fameScoreValues, surfacedSlugs)).toEqual({
    fameScoreValues,
    selectedDomains: ['arts'],
    selectedRegions: ['eastern-asia'],
    selectedConflictsMilestonesValues: ['science-innovation'],
    surfacedSlugs,
  });
});
