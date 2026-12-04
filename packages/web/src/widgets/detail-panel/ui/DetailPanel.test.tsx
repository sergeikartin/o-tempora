import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import type { Person } from '../../../shared/types';
import type { DetailPanelEntity } from '../lib/build-drawer-content';
import {
  DetailPanel,
  type DetailPanelMember,
  type ProfileViewState,
} from './DetailPanel';

afterEach(cleanup);

const closed = {
  member: null as DetailPanelMember | null,
  onOpenConnection: () => {},
};

function open(entity: DetailPanelEntity, isHidden = false) {
  return { ...closed, member: { entity, isHidden } };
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
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Napoleon',
  image: 'https://commons.wikimedia.org/wiki/Special:FilePath/Napoleon.jpg',
  imageAttribution: 'Jacques-Louis David, via Wikimedia Commons',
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
  const withDescription = {
    ...napoleon,
    description:
      'Napoleon Bonaparte was a French military commander and political leader.',
  };
  render(
    <DetailPanel
      {...open({ entityType: 'person', entity: withDescription })}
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
      {...open({
        entityType: 'person',
        entity: { ...napoleon, image: undefined, imageAttribution: undefined },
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

const withProfile = (profileView: ProfileViewState) => ({
  ...closed,
  member: {
    entity: {
      entityType: 'person' as const,
      entity: { ...napoleon, description: 'A long description.' },
    },
    isHidden: false,
    profileView,
  },
});

test('a loading Profile pins name and tagline over a placeholder, with no Description', () => {
  const { container } = render(
    <DetailPanel {...withProfile({ status: 'loading' })} onClose={() => {}} />,
  );

  expect(screen.getByText('Napoleon')).toBeTruthy();
  expect(
    screen.getByText('French military commander and emperor'),
  ).toBeTruthy();
  expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
  expect(screen.queryByText('A long description.')).toBeNull();
});

test('a loaded Profile replaces the Description and renders **bold** as elements', () => {
  const { container } = render(
    <DetailPanel
      {...withProfile({
        status: 'ready',
        profile: {
          overview: 'Rose from **artillery officer** to emperor.',
          keyMoments: [],
          interestingFacts: [],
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
  expect(screen.queryByText('A long description.')).toBeNull();
});

test('a failed Profile falls back to the Description in the wide panel', () => {
  render(
    <DetailPanel {...withProfile({ status: 'failed' })} onClose={() => {}} />,
  );

  expect(screen.getByText('A long description.')).toBeTruthy();
  expect(screen.getAllByRole('link', { name: /Wikipedia/ })).toHaveLength(1);
});

test('a Profile links each sourced passage and leaves unsourced facts readable', () => {
  const momentSource = 'https://en.wikipedia.org/wiki/Napoleon#Emperor';
  const factSource = 'https://en.wikipedia.org/wiki/Napoleon#Legacy';
  render(
    <DetailPanel
      {...withProfile({
        status: 'ready',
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
