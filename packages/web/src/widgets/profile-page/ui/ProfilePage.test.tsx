import type { MarkDataset, Person, Profile } from '@o-tempora/shared-types';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { trackEvent } from '../../../shared/lib/track-event';
import { ProfilePage } from './ProfilePage';

vi.mock('../../../shared/lib/track-event', () => ({
  trackEvent: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.mocked(trackEvent).mockClear();
});

const LEONARDO: Person = {
  id: 'p-leo',
  slug: 'leonardo-da-vinci',
  name: 'Leonardo da Vinci',
  fameScore: 98,
  tagline: 'Italian Renaissance polymath (1452–1519)',
  occupationDomain: 'arts',
  regionTags: ['southern-europe'],
  lifespan: { start: { year: 1452 }, end: { year: 1519 } },
  hasProfile: true,
};

const DATASET: MarkDataset = {
  people: [
    LEONARDO,
    {
      id: 'p-arch',
      slug: 'archimedes',
      name: 'Archimedes',
      fameScore: 95,
      tagline: 'Ancient Greek mathematician',
      occupationDomain: 'science-technology',
      regionTags: ['southern-europe'],
      lifespan: { start: { year: -286 }, end: { year: -211 } },
      hasProfile: true,
    },
    {
      id: 'p-verr',
      slug: 'andrea-del-verrocchio',
      name: 'Andrea del Verrocchio',
      fameScore: 84,
      tagline: 'Italian sculptor',
      occupationDomain: 'arts',
      regionTags: ['southern-europe'],
      lifespan: { start: { year: 1435 }, end: { year: 1488 } },
    },
    {
      id: 'p-mich',
      slug: 'michelangelo',
      name: 'Michelangelo',
      fameScore: 96,
      tagline: 'Italian sculptor and painter',
      occupationDomain: 'arts',
      regionTags: ['southern-europe'],
      lifespan: { start: { year: 1475 }, end: { year: 1564 } },
      hasProfile: true,
    },
  ],
  conflicts: [
    {
      id: 'c-it-wars',
      slug: 'italian-wars',
      name: 'Italian Wars',
      fameScore: 88,
      tagline: 'Series of conflicts in Italy',
      category: 'war',
      regionTags: ['southern-europe'],
      period: { start: { year: 1494 }, end: { year: 1559 } },
    },
  ],
  milestones: [],
};

const PROFILE: Profile = {
  overview: 'Leonardo was a **Renaissance** polymath.',
  keyMoments: [
    {
      date: 'c. 1494–1498',
      title: 'The Last Supper',
      text: 'Painted in **Milan**.',
      startYear: 1494,
      endYear: 1498,
    },
  ],
  interestingFacts: [{ text: 'Wrote in mirror script.', isLegend: true }],
  connections: [
    {
      slug: 'michelangelo',
      name: 'Michelangelo',
      lane: 'people',
      reason: 'Rival in Florence.',
    },
    {
      slug: 'archimedes',
      name: 'Archimedes',
      lane: 'people',
      reason: 'Studied his treatises.',
    },
  ],
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Leonardo_da_Vinci',
  image: 'https://commons.wikimedia.org/wiki/Special:FilePath/Leonardo.jpg',
  imageAttribution: 'Public domain',
};

const LEONARDO_SUBJECT = {
  entityType: 'person' as const,
  entity: LEONARDO,
};

test('renders Masthead, ProfileTimeline, Story Band, and honors Profile Anchors', () => {
  const { container } = render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={PROFILE}
      dataset={DATASET}
      anchor={{ kind: 'fact', index: 1 }}
    />,
  );

  expect(
    screen.getByRole('heading', { level: 1, name: 'Leonardo da Vinci' }),
  ).toBeTruthy();
  expect(container.querySelector('img[width="220"]')).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: /View on Timeline/i })
      .getAttribute('href'),
  ).toBe('/timeline/?e=leonardo-da-vinci');

  // Subject's own lifespan/event mark is rendered on the timeline
  expect(container.querySelector('[data-subject-mark]')).toBeTruthy();

  // Profile anchor marks #fact-1
  const anchoredFact = container.querySelector('#fact-1');
  expect(anchoredFact?.getAttribute('data-anchored')).toBe('true');

  // Profiled peer links directly to /<slug>/
  const michLink = screen.getByRole('link', { name: /Michelangelo/i });
  expect(michLink.getAttribute('href')).toBe('/michelangelo/');
});

test('hovering a contemporary or non-contemporary connection projects onto ProfileTimeline', () => {
  const { container } = render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={PROFILE}
      dataset={DATASET}
    />,
  );

  const michLink = screen.getByRole('link', { name: /Michelangelo/i });
  fireEvent.mouseEnter(michLink);
  expect(
    container.querySelector('[data-projected-connection="p-mich"]'),
  ).toBeTruthy();
  fireEvent.mouseLeave(michLink);
  expect(
    container.querySelector('[data-projected-connection="p-mich"]'),
  ).toBeNull();

  const archLink = screen.getByRole('link', { name: /Archimedes/i });
  fireEvent.mouseEnter(archLink);
  expect(
    container.querySelector('[data-edge-connection="archimedes"]'),
  ).toBeTruthy();
});

test('clicking an unprofiled peer or World Event toggles an inline peek with Open on Timeline link', () => {
  const { container } = render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={PROFILE}
      dataset={DATASET}
    />,
  );

  // Switch peer scope to "All peers" to reveal unprofiled Andrea del Verrocchio
  fireEvent.click(screen.getByRole('button', { name: 'All peers' }));
  const verrBtn = screen.getByRole('button', {
    name: /Andrea del Verrocchio/i,
  });
  fireEvent.click(verrBtn);

  const peek = container.querySelector('[data-inline-peek="p-verr"]');
  expect(peek).toBeTruthy();
  expect(peek?.querySelector('a')?.getAttribute('href')).toBe(
    '/timeline/?e=andrea-del-verrocchio',
  );
});

test('renders Conflict Profile Page with People Alive Then grouped by Occupation Domain and part-of-conflict badge', () => {
  const conflict = DATASET.conflicts[0];
  expect(conflict).toBeDefined();
  if (!conflict) return;
  const datasetWithChild: MarkDataset = {
    ...DATASET,
    conflicts: [
      ...DATASET.conflicts,
      {
        id: 'c-sub',
        slug: 'battle-of-marignano',
        name: 'Battle of Marignano',
        fameScore: 76,
        tagline: 'Battle in 1515',
        category: 'war',
        regionTags: ['southern-europe'],
        parentId: 'c-it-wars',
        at: { year: 1515 },
      },
    ],
  };
  render(
    <ProfilePage
      subject={{ entityType: 'conflict', entity: conflict }}
      profile={{
        overview: 'Wars across Italy.',
        keyMoments: [],
        interestingFacts: [],
        connections: [],
        wikipediaUrl: 'https://en.wikipedia.org/wiki/Italian_Wars',
      }}
      dataset={datasetWithChild}
    />,
  );

  expect(
    screen.getByRole('heading', { level: 1, name: 'Italian Wars' }),
  ).toBeTruthy();
  expect(
    screen.getByRole('heading', { level: 3, name: 'People Alive Then' }),
  ).toBeTruthy();
  expect(screen.getByText('part of conflict')).toBeTruthy();
});

test('smoothly scrolls the World Events lane when hovering an event hidden below the lane fold', () => {
  const crowdedDataset: MarkDataset = {
    ...DATASET,
    conflicts: Array.from({ length: 10 }, (_, i) => ({
      id: `c-war-${i}`,
      slug: `war-${i}`,
      name: `War ${i}`,
      fameScore: 95 - i,
      tagline: `Conflict ${i}`,
      category: 'war' as const,
      regionTags: ['southern-europe' as const],
      period: { start: { year: 1460 }, end: { year: 1510 } },
    })),
  };
  const { container } = render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={PROFILE}
      dataset={crowdedDataset}
    />,
  );

  const lane = container.querySelector('[data-profile-events-lane]');
  expect(lane).toBeTruthy();
  if (!lane) return;

  Object.defineProperty(lane, 'clientHeight', {
    value: 120,
    configurable: true,
  });
  Object.defineProperty(lane, 'scrollHeight', {
    value: 400,
    configurable: true,
  });
  Object.defineProperty(lane, 'scrollTop', {
    value: 0,
    writable: true,
    configurable: true,
  });
  const scrollTo = vi.fn();
  lane.scrollTo = scrollTo;

  // Hovering the lowest-ranked event in the World Events list (packed into the bottom row) scrolls it into view
  const lowestEventLink = screen.getByRole('link', { name: /War 9/i });
  fireEvent.mouseEnter(lowestEventLink);

  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledWith(
    expect.objectContaining({
      behavior: 'smooth',
      top: expect.any(Number),
    }),
  );
  const call = scrollTo.mock.calls[0]?.[0] as { top: number };
  expect(call.top).toBeGreaterThan(0);
});

test('World Events link directly to Profile Page or timeline and timeline clicks pin highlight', () => {
  const { container } = render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={PROFILE}
      dataset={DATASET}
    />,
  );

  // Unprofiled World Event links directly to /timeline/?e=<slug>
  const italianWarsLink = screen.getByRole('link', { name: /Italian Wars/i });
  expect(italianWarsLink.getAttribute('href')).toBe(
    '/timeline/?e=italian-wars',
  );

  // Clicking the timeline mark keeps the matching row highlighted after mouse leave
  const timelineMark = screen.getByRole('button', { name: /Italian Wars/i });
  fireEvent.mouseEnter(timelineMark);
  fireEvent.click(timelineMark);
  fireEvent.mouseLeave(timelineMark);
  expect(
    container.querySelector('[data-event-highlighted="true"]'),
  ).toBeTruthy();
});

test('marks ProfileTimeline as stuck only when scrolled past its sticky sentinel', () => {
  let observerCallback: IntersectionObserverCallback | undefined;
  const disconnect = vi.fn();
  class MockIntersectionObserver implements IntersectionObserver {
    readonly root = null;
    readonly rootMargin = '';
    readonly scrollMargin = '';
    readonly thresholds = [0];
    constructor(cb: IntersectionObserverCallback) {
      observerCallback = cb;
    }
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = disconnect;
    takeRecords = () => [];
  }
  const originalIO = globalThis.IntersectionObserver;
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

  try {
    const { container, unmount } = render(
      <ProfilePage
        subject={LEONARDO_SUBJECT}
        profile={PROFILE}
        dataset={DATASET}
      />,
    );
    const timeline = container.querySelector('[data-profile-timeline]');
    expect(timeline?.getAttribute('data-stuck')).toBeNull();

    const trigger = (isIntersecting: boolean, top: number) => {
      act(() => {
        observerCallback?.(
          [
            {
              isIntersecting,
              boundingClientRect: { top } as DOMRectReadOnly,
            } as IntersectionObserverEntry,
          ],
          {} as IntersectionObserver,
        );
      });
    };

    // Sentinel below the viewport at initial load: not stuck
    trigger(false, 600);
    expect(timeline?.getAttribute('data-stuck')).toBeNull();

    // Sentinel scrolled above the viewport: stuck
    trigger(false, -1);
    expect(timeline?.getAttribute('data-stuck')).toBe('true');

    // Sentinel scrolled back into view: no longer stuck
    trigger(true, 10);
    expect(timeline?.getAttribute('data-stuck')).toBeNull();

    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  } finally {
    vi.stubGlobal('IntersectionObserver', originalIO);
  }
});

test('tracks low-cardinality analytics events for Profile Page interactions', () => {
  const { container } = render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={PROFILE}
      dataset={DATASET}
    />,
  );

  // Masthead links
  fireEvent.click(screen.getByRole('link', { name: /View on Timeline/i }));
  expect(trackEvent).toHaveBeenLastCalledWith('profile_view_on_timeline', {
    entityType: 'person',
  });

  fireEvent.click(screen.getByRole('link', { name: /Wikipedia/i }));
  expect(trackEvent).toHaveBeenLastCalledWith('profile_external_link', {
    kind: 'wikipedia',
  });

  // Timeline mark click (moment + event)
  fireEvent.click(screen.getByRole('button', { name: /The Last Supper/i }));
  expect(trackEvent).toHaveBeenLastCalledWith('profile_timeline_click', {
    kind: 'moment',
  });

  fireEvent.click(screen.getByRole('button', { name: /Italian Wars/i }));
  expect(trackEvent).toHaveBeenLastCalledWith('profile_timeline_click', {
    kind: 'event',
  });

  // Scope & event filters (no-op clicks do not fire)
  vi.mocked(trackEvent).mockClear();
  fireEvent.click(screen.getByRole('button', { name: 'All peers' }));
  expect(trackEvent).toHaveBeenLastCalledWith('profile_filter_change', {
    filter: 'peers',
    value: 'all',
  });
  vi.mocked(trackEvent).mockClear();
  fireEvent.click(screen.getByRole('button', { name: 'All peers' }));
  expect(trackEvent).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('tab', { name: /All \(/i }));
  expect(trackEvent).toHaveBeenLastCalledWith('profile_filter_change', {
    filter: 'events',
    value: 'all',
  });

  // Peer peek open (closing does not fire) + inline peek link
  const verrBtn = screen.getByRole('button', {
    name: /Andrea del Verrocchio/i,
  });
  fireEvent.click(verrBtn);
  expect(trackEvent).toHaveBeenLastCalledWith('profile_entity_click', {
    section: 'peers',
    target: 'peek',
  });
  const peekLink = container.querySelector('[data-inline-peek="p-verr"] a');
  expect(peekLink).toBeTruthy();
  if (peekLink) fireEvent.click(peekLink);
  expect(trackEvent).toHaveBeenLastCalledWith('profile_entity_click', {
    section: 'peers',
    target: 'timeline',
  });
  vi.mocked(trackEvent).mockClear();
  fireEvent.click(verrBtn);
  expect(trackEvent).not.toHaveBeenCalled();

  // Profiled peer link & World Event link
  fireEvent.click(screen.getByRole('link', { name: /Michelangelo/i }));
  expect(trackEvent).toHaveBeenLastCalledWith('profile_entity_click', {
    section: 'peers',
    target: 'profile',
  });

  fireEvent.click(screen.getByRole('link', { name: /Italian Wars/i }));
  expect(trackEvent).toHaveBeenLastCalledWith('profile_entity_click', {
    section: 'events',
    target: 'timeline',
  });
});

test('direct timeline hover avoids selection halo while card hover and click apply it, and bottom lane reports vertical overflow', () => {
  const { container } = render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={PROFILE}
      dataset={DATASET}
    />,
  );

  // Direct timeline hover highlights the event row below without setting data-mark-selected on the mark itself
  const eventMark = screen.getByRole('button', { name: /Italian Wars/i });
  fireEvent.mouseEnter(eventMark);
  expect(eventMark.getAttribute('data-mark-selected')).toBeNull();
  expect(
    container.querySelector('[data-event-highlighted="true"]'),
  ).toBeTruthy();
  fireEvent.mouseLeave(eventMark);

  // Hovering the matching World Event row below cross-highlights the timeline mark with data-mark-selected
  const eventLink = screen.getByRole('link', { name: /Italian Wars/i });
  fireEvent.mouseEnter(eventLink);
  expect(eventMark.getAttribute('data-mark-selected')).toBe('true');
  fireEvent.mouseLeave(eventLink);
  expect(eventMark.getAttribute('data-mark-selected')).toBeNull();

  // Direct hover on a Key Moment mark does not set data-mark-selected; hovering its card below does
  const momentMark = screen.getByRole('button', { name: /The Last Supper/i });
  fireEvent.mouseEnter(momentMark);
  expect(momentMark.getAttribute('data-mark-selected')).toBeNull();
  fireEvent.mouseLeave(momentMark);

  const momentCard = container.querySelector('#moment-1');
  expect(momentCard).toBeTruthy();
  if (momentCard) {
    fireEvent.mouseEnter(momentCard);
    expect(momentMark.getAttribute('data-mark-selected')).toBe('true');
    fireEvent.mouseLeave(momentCard);
    expect(momentMark.getAttribute('data-mark-selected')).toBeNull();
  }

  // Bottom World Events lane exposes data-has-more-below when vertically scrollable
  const eventsLane = container.querySelector<HTMLElement>(
    '[data-profile-events-lane]',
  );
  expect(eventsLane).toBeTruthy();
  if (eventsLane) {
    Object.defineProperty(eventsLane, 'clientHeight', {
      value: 100,
      configurable: true,
    });
    Object.defineProperty(eventsLane, 'scrollHeight', {
      value: 260,
      configurable: true,
    });
    Object.defineProperty(eventsLane, 'scrollTop', {
      value: 0,
      writable: true,
      configurable: true,
    });
    fireEvent.scroll(eventsLane);
    expect(eventsLane.dataset.hasMoreBelow).toBe('true');
    eventsLane.scrollTop = 160;
    fireEvent.scroll(eventsLane);
    expect(eventsLane.dataset.hasMoreBelow).toBe('false');
  }
});
