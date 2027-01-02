import type { MarkDataset, Person, Profile } from '@o-tempora/shared-types';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import * as trackEventModule from '../../../shared/lib/track-event';
import { ProfilePage } from './ProfilePage';

let trackEvent: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  trackEvent = vi
    .spyOn(trackEventModule, 'trackEvent')
    .mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
  events: [
    {
      id: 'c-it-wars',
      slug: 'italian-wars',
      name: 'Italian Wars',
      fameScore: 88,
      tagline: 'Series of conflicts in Italy',
      categoryGroup: 'conflicts',
      regionTags: ['southern-europe'],
      period: { start: { year: 1494 }, end: { year: 1559 } },
    },
  ],
};

const PROFILE: Profile = {
  overview: 'Leonardo was a **Renaissance** polymath.',
  keyMoments: [
    {
      date: 'c. 1494–1498',
      period: {
        start: { year: 1494, approximate: true },
        end: { year: 1498, approximate: true },
      },
      title: 'The Last Supper',
      text: 'Painted in **Milan**.',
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
  expect(container.querySelector('img[width="140"]')).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: /See era on Timeline/i })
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

  // Generations & Connections rows project onto ProfileTimeline without floating tooltips
  expect(screen.queryByRole('tooltip')).toBeNull();
});

test('unprofiled peers and World Events appear directly without filters and link to /entry/?s=<slug> without inline peeks', () => {
  const { container } = render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={PROFILE}
      dataset={DATASET}
    />,
  );

  const verrLink = screen.getByRole('link', {
    name: /Andrea del Verrocchio/i,
  });
  expect(verrLink.getAttribute('href')).toBe('/entry/?s=andrea-del-verrocchio');
  expect(container.querySelector('[data-inline-peek]')).toBeNull();
  expect(screen.queryByRole('tablist')).toBeNull();
});

test('Overview mode renders Person, Conflict, and Milestone without Story Band or "from Wikipedia" label', () => {
  const onRetry = vi.fn();
  const verrocchio = DATASET.people[2];
  if (!verrocchio) throw new Error('missing fixture');
  const { container, rerender } = render(
    <ProfilePage
      subject={{ entityType: 'person', entity: verrocchio }}
      overview={{
        details: {
          description: 'Florentine painter and sculptor who trained Leonardo.',
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Andrea_del_Verrocchio',
        },
        status: 'ready',
        onRetry,
      }}
      dataset={DATASET}
    />,
  );

  expect(
    screen.getByRole('heading', { level: 1, name: 'Andrea del Verrocchio' }),
  ).toBeTruthy();
  expect(container.textContent).toContain(
    'Florentine painter and sculptor who trained Leonardo.',
  );
  expect(container.textContent).not.toMatch(/from Wikipedia/i);
  expect(
    screen
      .getByRole('link', { name: 'Read on Wikipedia ↗' })
      .getAttribute('href'),
  ).toBe('https://en.wikipedia.org/wiki/Andrea_del_Verrocchio');
  expect(
    screen
      .getByRole('link', { name: /See era on Timeline/i })
      .getAttribute('href'),
  ).toBe('/timeline/?e=andrea-del-verrocchio');
  expect(container.querySelector('[data-profile-timeline]')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Key moments' })).toBeNull();

  // Conflict-group Event overview
  const conflict = DATASET.events[0];
  if (!conflict) throw new Error('missing conflict');
  rerender(
    <ProfilePage
      subject={{ entityType: 'event', entity: conflict }}
      overview={{
        details: {
          description: 'A series of Renaissance conflicts.',
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Italian_Wars',
        },
        status: 'ready',
        onRetry,
      }}
      dataset={DATASET}
    />,
  );
  expect(
    screen.getByRole('heading', { level: 1, name: 'Italian Wars' }),
  ).toBeTruthy();
  expect(
    screen.getByRole('heading', { level: 3, name: 'People Alive Then' }),
  ).toBeTruthy();

  // Science-group Event overview with failed detail fetch keeps Masthead + Timeline and offers retry
  rerender(
    <ProfilePage
      subject={{
        entityType: 'event',
        entity: {
          id: 'm-print',
          slug: 'printing-press',
          name: 'Printing press',
          fameScore: 86,
          tagline: 'Movable type in Mainz',
          categoryGroup: 'science-innovation',
          regionTags: ['western-europe'],
          at: { year: 1455 },
        },
      }}
      overview={{
        details: null,
        status: 'failed',
        onRetry,
      }}
      dataset={DATASET}
    />,
  );
  expect(
    screen.getByRole('heading', { level: 1, name: 'Printing press' }),
  ).toBeTruthy();
  expect(container.querySelector('[data-profile-timeline]')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test('renders Event Profile Page with People Alive Then grouped by Occupation Domain', () => {
  const conflict = DATASET.events[0];
  expect(conflict).toBeDefined();
  if (!conflict) return;
  const datasetWithChild: MarkDataset = {
    ...DATASET,
    events: [
      ...DATASET.events,
      {
        id: 'c-sub',
        slug: 'battle-of-marignano',
        name: 'Battle of Marignano',
        fameScore: 76,
        tagline: 'Battle in 1515',
        categoryGroup: 'conflicts',
        regionTags: ['southern-europe'],
        at: { year: 1515 },
      },
    ],
  };
  render(
    <ProfilePage
      subject={{ entityType: 'event', entity: conflict }}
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
  expect(screen.getAllByText('Battle of Marignano').length).toBeGreaterThan(0);
});

test('smoothly scrolls the World Events lane when hovering an event hidden below the lane fold', () => {
  const crowdedDataset: MarkDataset = {
    ...DATASET,
    events: Array.from({ length: 10 }, (_, i) => ({
      id: `c-war-${i}`,
      slug: `war-${i}`,
      name: `War ${i}`,
      fameScore: 95 - i,
      tagline: `Conflict ${i}`,
      categoryGroup: 'conflicts' as const,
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

  // Unprofiled World Event links directly to /entry/?s=<slug>
  const italianWarsLink = screen.getByRole('link', { name: /Italian Wars/i });
  expect(italianWarsLink.getAttribute('href')).toBe('/entry/?s=italian-wars');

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
  render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={PROFILE}
      dataset={DATASET}
    />,
  );

  // Masthead links
  fireEvent.click(screen.getByRole('link', { name: /See era on Timeline/i }));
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

  // Unprofiled peer link navigates directly to Overview Page
  const verrLink = screen.getByRole('link', {
    name: /Andrea del Verrocchio/i,
  });
  fireEvent.click(verrLink);
  expect(trackEvent).toHaveBeenLastCalledWith('profile_entity_click', {
    section: 'peers',
    target: 'overview',
  });

  // Profiled peer link & World Event link
  fireEvent.click(screen.getByRole('link', { name: /Michelangelo/i }));
  expect(trackEvent).toHaveBeenLastCalledWith('profile_entity_click', {
    section: 'peers',
    target: 'profile',
  });

  fireEvent.click(screen.getByRole('link', { name: /Italian Wars/i }));
  expect(trackEvent).toHaveBeenLastCalledWith('profile_entity_click', {
    section: 'events',
    target: 'overview',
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

test('renders approximate-date dots on approximate Key Moment marks (points and spans) and omits them on exact marks', () => {
  const approxProfile: Profile = {
    ...PROFILE,
    keyMoments: [
      {
        date: 'c. 1470',
        at: { year: 1470, approximate: true },
        title: 'Approximate point',
        text: 'Approximate point moment.',
      },
      {
        date: '1480',
        at: { year: 1480 },
        title: 'Exact point',
        text: 'Exact point moment.',
      },
      {
        date: 'c. 1494–1498',
        period: {
          start: { year: 1494, approximate: true },
          end: { year: 1498, approximate: true },
        },
        title: 'Approximate span',
        text: 'Approximate span moment.',
      },
    ],
  };

  render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={approxProfile}
      dataset={DATASET}
    />,
  );

  // Approximate point has dot + halo + 6 symmetric approximate-tail circles (8 total)
  const approxPointBtn = screen.getByRole('button', {
    name: /Approximate point/i,
  });
  expect(approxPointBtn.querySelectorAll('circle')).toHaveLength(8);

  // Exact point has only dot + halo (2 total)
  const exactPointBtn = screen.getByRole('button', { name: /Exact point/i });
  expect(exactPointBtn.querySelectorAll('circle')).toHaveLength(2);

  // Approximate span has 3 circles on each end (6 total)
  const approxSpanBtn = screen.getByRole('button', {
    name: /Approximate span/i,
  });
  expect(approxSpanBtn.querySelectorAll('circle')).toHaveLength(6);
});

test('hovering an off-timeline connected World Event shows an edge indicator pill in ProfileTimeline', () => {
  const datasetWithOffTimelineEvent: MarkDataset = {
    ...DATASET,
    events: [
      ...DATASET.events,
      {
        id: 'm-modern',
        slug: 'modern-tribute',
        name: 'Modern Tribute',
        fameScore: 80,
        tagline: 'Centuries after Leonardo',
        categoryGroup: 'social-culture',
        regionTags: ['southern-europe'],
        at: { year: 1950 },
      },
    ],
  };

  const { container } = render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={{
        ...PROFILE,
        connections: [
          ...PROFILE.connections,
          {
            slug: 'modern-tribute',
            name: 'Modern Tribute',
            lane: 'events',
            reason: 'Commemorated centuries later.',
          },
        ],
      }}
      dataset={datasetWithOffTimelineEvent}
    />,
  );

  const offEventLink = screen.getByRole('link', { name: /Modern Tribute/i });
  fireEvent.mouseEnter(offEventLink);
  expect(container.querySelector('[data-edge-event="m-modern"]')).toBeTruthy();
  fireEvent.mouseLeave(offEventLink);
  expect(container.querySelector('[data-edge-event="m-modern"]')).toBeNull();
});

test('omits empty Story Band panels when key moments or interesting facts are absent', () => {
  const { rerender } = render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={{ ...PROFILE, interestingFacts: [] }}
      dataset={DATASET}
    />,
  );
  expect(screen.getByRole('heading', { name: 'Key moments' })).toBeTruthy();
  expect(
    screen.queryByRole('heading', { name: 'Interesting facts' }),
  ).toBeNull();

  rerender(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={{ ...PROFILE, keyMoments: [], interestingFacts: [] }}
      dataset={DATASET}
    />,
  );
  expect(screen.queryByRole('heading', { name: 'Key moments' })).toBeNull();
  expect(
    screen.queryByRole('heading', { name: 'Interesting facts' }),
  ).toBeNull();
});

test('updates ProfileTimeline stuck state on window scroll past the sentinel', () => {
  const { container } = render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={PROFILE}
      dataset={DATASET}
    />,
  );
  const timeline = container.querySelector('[data-profile-timeline]');
  const sentinel = timeline?.previousElementSibling;
  expect(sentinel).toBeTruthy();
  if (!sentinel) return;

  let sentinelTop = 120;
  vi.spyOn(sentinel, 'getBoundingClientRect').mockImplementation(
    () => ({ top: sentinelTop }) as DOMRect,
  );

  fireEvent.scroll(window);
  expect(timeline?.getAttribute('data-stuck')).toBeNull();

  sentinelTop = -40;
  fireEvent.scroll(window);
  expect(timeline?.getAttribute('data-stuck')).toBe('true');

  sentinelTop = 10;
  fireEvent.scroll(window);
  expect(timeline?.getAttribute('data-stuck')).toBeNull();
});

test('hides portrait figure on error', () => {
  const { container } = render(
    <ProfilePage
      subject={LEONARDO_SUBJECT}
      profile={PROFILE}
      dataset={DATASET}
    />,
  );
  const img = container.querySelector('img[width="140"]');
  expect(img).toBeTruthy();
  if (!img) return;
  fireEvent.error(img);
  expect(container.querySelector('img[width="140"]')).toBeNull();
});
