import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import type { TimelineEntity } from '../../../shared/lib/entity';
import type { EntityDetails, Person } from '../../../shared/types';
import type { DetailPanelContentState } from '../model/use-detail-panel-content';
import { DetailPanel, type DetailPanelMember } from './DetailPanel';

afterEach(cleanup);

const closed = {
  member: null as DetailPanelMember | null,
  onOpenConnection: () => {},
};

const napoleonDetails: EntityDetails = {
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Napoleon',
  image: 'https://commons.wikimedia.org/wiki/Special:FilePath/Napoleon.jpg',
  imageAttribution: 'Jacques-Louis David, via Wikimedia Commons',
};

function open(
  entity: TimelineEntity,
  isHidden = false,
  content: DetailPanelContentState = {
    status: 'details',
    details: napoleonDetails,
  },
  onRetry?: () => void,
) {
  return { ...closed, member: { entity, isHidden, content, onRetry } };
}

const napoleon: Person = {
  id: '69880',
  slug: '69880',
  name: 'Napoleon',
  lifespan: { start: { year: 1769 }, end: { year: 1821 } },
  occupationDomain: 'institutions',
  regionTags: [],
  fameScore: 100,
  tagline: 'French military commander and emperor',
};

test('renders an inert, contentless panel when selected is null', () => {
  const { container } = render(<DetailPanel {...closed} onClose={() => {}} />);
  const panel = container.querySelector('aside');
  expect(panel).toBeTruthy();
  expect(panel?.hasAttribute('inert')).toBe(true);
  expect(panel?.textContent).toBe('');
});

test('renders name, tagline, image, credit line, and a Wikipedia link', () => {
  render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon })}
      onClose={() => {}}
    />,
  );

  expect(screen.getByText('Napoleon')).toBeTruthy();
  expect(
    screen.getByText('French military commander and emperor'),
  ).toBeTruthy();
  expect(
    screen.getByText('Jacques-Louis David, via Wikimedia Commons'),
  ).toBeTruthy();
  const image = screen.getByRole('img') as HTMLImageElement;
  expect(image.src).toContain('Napoleon.jpg?width=400');
  const link = screen.getByRole('link', {
    name: /Wikipedia/,
  }) as HTMLAnchorElement;
  expect(link.href).toBe('https://en.wikipedia.org/wiki/Napoleon');
  expect(link.target).toBe('_blank');
});

test('does not render a date line for a person (tagline already carries dates)', () => {
  const { container } = render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon })}
      onClose={() => {}}
    />,
  );
  expect(container.querySelector('[class*="dateLine"]')).toBeNull();
});

test('renders description as a body paragraph, below the tagline subtitle, when present', () => {
  render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon }, false, {
        status: 'details',
        details: {
          ...napoleonDetails,
          description:
            'Napoleon Bonaparte was a French military commander and political leader.',
        },
      })}
      onClose={() => {}}
    />,
  );

  expect(
    screen.getByText('French military commander and emperor'),
  ).toBeTruthy();
  expect(
    screen.getByText(
      'Napoleon Bonaparte was a French military commander and political leader.',
    ),
  ).toBeTruthy();
});

test('shows the tagline subtitle alone, with no empty/placeholder body paragraph, when description is absent', () => {
  const { container } = render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon })}
      onClose={() => {}}
    />,
  );

  expect(
    screen.getByText('French military commander and emperor'),
  ).toBeTruthy();
  const emptyParagraphs = Array.from(container.querySelectorAll('p')).filter(
    (p) => p.textContent === '',
  );
  expect(emptyParagraphs.length).toBe(0);
});

test('omits the image slot entirely when the entity has no image', () => {
  render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon }, false, {
        status: 'details',
        details: { wikipediaUrl: napoleonDetails.wikipediaUrl },
      })}
      onClose={() => {}}
    />,
  );
  expect(screen.queryByRole('img')).toBeNull();
});

test('hides the image (and its credit line) after the <img> fails to load at runtime', () => {
  render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon })}
      onClose={() => {}}
    />,
  );

  fireEvent.error(screen.getByRole('img'));

  expect(screen.queryByRole('img')).toBeNull();
  expect(
    screen.queryByText('Jacques-Louis David, via Wikimedia Commons'),
  ).toBeNull();
});

test("a different entity sharing the exact same image URL still gets a fresh attempt after another entity's image failed", () => {
  const napoleonTwin: typeof napoleon = {
    ...napoleon,
    id: 'Q-other',
    name: 'Someone Else',
  };
  const { rerender } = render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon })}
      onClose={() => {}}
    />,
  );

  fireEvent.error(screen.getByRole('img'));
  expect(screen.queryByRole('img')).toBeNull();

  rerender(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleonTwin })}
      onClose={() => {}}
    />,
  );
  expect(screen.getByRole('img')).toBeTruthy();
});

test('clicking the close button calls onClose', () => {
  const onClose = vi.fn();
  render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon })}
      onClose={onClose}
    />,
  );

  fireEvent.click(screen.getByLabelText('Close details'));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('pressing Escape calls onClose', () => {
  const onClose = vi.fn();
  render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon })}
      onClose={onClose}
    />,
  );

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('clicking outside the panel calls onClose', () => {
  const onClose = vi.fn();
  render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon })}
      onClose={onClose}
    />,
  );

  fireEvent.pointerDown(document.body, { clientX: 0, clientY: 0 });
  fireEvent.pointerUp(document.body, { clientX: 0, clientY: 0 });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('clicking inside the panel does not call onClose', () => {
  const onClose = vi.fn();
  render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon })}
      onClose={onClose}
    />,
  );

  fireEvent.pointerDown(screen.getByText('Napoleon'), {
    clientX: 0,
    clientY: 0,
  });
  fireEvent.pointerUp(screen.getByText('Napoleon'), { clientX: 0, clientY: 0 });
  expect(onClose).not.toHaveBeenCalled();
});

test('dragging outside the panel (e.g. panning the timeline) does not call onClose', () => {
  const onClose = vi.fn();
  render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon })}
      onClose={onClose}
    />,
  );

  fireEvent.pointerDown(document.body, { clientX: 0, clientY: 0 });
  fireEvent.pointerUp(document.body, { clientX: 50, clientY: 0 });
  expect(onClose).not.toHaveBeenCalled();
});

// The mobile sheet only covers 80vh (DetailPanel.module.css), leaving a
// strip of the timeline's own tappable marks exposed above it — this
// backdrop covers that strip so a dismiss tap can't land on a mark
// underneath and open a different entity instead of closing this one.
test('clicking the mobile backdrop calls onClose', () => {
  const onClose = vi.fn();
  render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon })}
      onClose={onClose}
    />,
  );

  fireEvent.click(screen.getByLabelText('Close'));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('no backdrop is rendered when the panel is closed', () => {
  render(<DetailPanel {...closed} onClose={() => {}} />);

  expect(screen.queryByLabelText('Close')).toBeNull();
});

test('a hidden single member is noted under its tagline', () => {
  render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon }, true)}
      onClose={() => {}}
    />,
  );
  expect(screen.getByText('Hidden by filters')).toBeTruthy();
});

const withProfile = (
  content: DetailPanelContentState,
  onRetry?: () => void,
) => ({
  ...closed,
  member: {
    entity: {
      entityType: 'person' as const,
      entity: napoleon,
    },
    isHidden: false,
    content,
    onRetry,
  },
});

test('a loading Profile pins name and tagline over a placeholder', () => {
  const { container } = render(
    <DetailPanel
      {...withProfile({ status: 'loading', kind: 'profile' })}
      onClose={() => {}}
    />,
  );

  expect(screen.getByText('Napoleon')).toBeTruthy();
  expect(
    screen.getByText('French military commander and emperor'),
  ).toBeTruthy();
  expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
});

test('a loaded Profile renders **bold** as elements and its Wikipedia link', () => {
  const { container } = render(
    <DetailPanel
      {...withProfile({
        status: 'profile',
        profile: {
          overview: 'Rose from **artillery officer** to emperor.',
          keyMoments: [],
          interestingFacts: [],
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Napoleon',
        },
        color: 'red',
        connections: [],
      })}
      onClose={() => {}}
    />,
  );

  expect(container.querySelector('strong')?.textContent).toBe(
    'artillery officer',
  );
  expect(container.querySelector('[aria-busy]')).toBeNull();
  expect(screen.getAllByRole('link', { name: /Wikipedia/ })).toHaveLength(1);
});

test('a failed Profile shows Tagline and a retry button', () => {
  const onRetry = vi.fn();
  render(
    <DetailPanel
      {...withProfile({ status: 'failed' }, onRetry)}
      onClose={() => {}}
    />,
  );

  expect(
    screen.getByText('French military commander and emperor'),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test('a loading non-Profile shows header and placeholder; a failed one offers retry', () => {
  const onRetry = vi.fn();
  const { container, rerender } = render(
    <DetailPanel
      {...open(
        { entityType: 'person', entity: napoleon },
        false,
        { status: 'loading', kind: 'details' },
        onRetry,
      )}
      onClose={() => {}}
    />,
  );
  expect(screen.getByText('Napoleon')).toBeTruthy();
  expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();

  rerender(
    <DetailPanel
      {...open(
        { entityType: 'person', entity: napoleon },
        false,
        { status: 'failed' },
        onRetry,
      )}
      onClose={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test('a Profile links each sourced passage and leaves unsourced facts readable', () => {
  const momentSource = 'https://en.wikipedia.org/wiki/Napoleon#Emperor';
  const factSource = 'https://en.wikipedia.org/wiki/Napoleon#Legacy';
  render(
    <DetailPanel
      {...withProfile({
        status: 'profile',
        color: 'currentColor',
        profile: {
          overview: 'Overview.',
          keyMoments: [
            {
              date: '1804',
              title: 'Emperor',
              text: 'Moment.',
              sourceUrl: momentSource,
            },
          ],
          interestingFacts: [
            { text: 'Sourced fact.', isLegend: false, sourceUrl: factSource },
            { text: 'Unsourced fact.', isLegend: false },
          ],
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Napoleon',
        },
        connections: [],
      })}
      onClose={() => {}}
    />,
  );
  const links = screen.getAllByRole('link', { name: 'Source ↗' });
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    momentSource,
    factSource,
  ]);
  for (const link of links) {
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  }
  expect(screen.getByText('Unsourced fact.')).toBeTruthy();
});

test('shows a profile-in-progress notice for entities without a Profile, and hides it when a Profile is shown', () => {
  const { rerender } = render(
    <DetailPanel
      {...open({ entityType: 'person', entity: napoleon })}
      onClose={() => {}}
    />,
  );

  expect(
    screen.getByRole('heading', { name: 'Profile in progress' }),
  ).toBeTruthy();
  expect(
    screen.getByText(
      'Key moments, interesting facts, and connections for this entry are still being written.',
    ),
  ).toBeTruthy();

  rerender(
    <DetailPanel
      {...withProfile({
        status: 'profile',
        color: 'currentColor',
        profile: {
          overview: 'Overview.',
          keyMoments: [],
          interestingFacts: [],
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Napoleon',
        },
        connections: [],
      })}
      onClose={() => {}}
    />,
  );

  expect(
    screen.queryByRole('heading', { name: 'Profile in progress' }),
  ).toBeNull();
});

test('a Profile renders Key Moment duration marks from structured startYear/endYear, not date regexes', () => {
  const { container } = render(
    <DetailPanel
      {...withProfile({
        status: 'profile',
        color: 'currentColor',
        profile: {
          overview: 'Overview.',
          keyMoments: [
            {
              // Contains a hyphenated day range in one year: point, not span.
              date: '26–27 April 1989',
              title: 'Single-year episode',
              text: 'Text.',
              startYear: 1989,
            },
            {
              // Multi-year BCE span where text between numbers broke regex checks.
              date: '490 BCE – 479 BCE',
              title: 'Multi-year campaign',
              text: 'Text.',
              startYear: -489,
              endYear: -478,
            },
          ],
          interestingFacts: [],
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Napoleon',
        },
        connections: [],
      })}
      onClose={() => {}}
    />,
  );

  const items = Array.from(container.querySelectorAll('ol li'));
  expect(items).toHaveLength(2);
  expect(items[0]?.querySelector('[data-mark-kind="point"]')).toBeTruthy();
  expect(items[0]?.querySelector('[data-mark-kind="span"]')).toBeNull();
  expect(items[1]?.querySelector('[data-mark-kind="span"]')).toBeTruthy();
  expect(items[1]?.querySelector('[data-mark-kind="point"]')).toBeNull();
});
