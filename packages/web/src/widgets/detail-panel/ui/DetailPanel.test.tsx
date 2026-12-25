import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import type { TimelineEntity } from '../../../shared/lib/entity';
import type { EntityDetails, Person } from '../../../shared/types';
import type { DetailPanelContentState } from '../model/use-detail-panel-content';
import { DetailPanel, type DetailPanelMember } from './DetailPanel';

afterEach(cleanup);

const closed = {
  member: null as DetailPanelMember | null,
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
  return { member: { entity, isHidden, content, onRetry } };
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
  member: {
    entity: {
      entityType: 'person' as const,
      entity: { ...napoleon, hasProfile: true as const },
    },
    isHidden: false,
    content,
    onRetry,
  },
});

test('a loading profiled entity pins name and tagline over a placeholder', () => {
  const { container } = render(
    <DetailPanel {...withProfile({ status: 'loading' })} onClose={() => {}} />,
  );

  expect(screen.getByText('Napoleon')).toBeTruthy();
  expect(
    screen.getByText('French military commander and emperor'),
  ).toBeTruthy();
  expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
});

test('a loaded profiled entity renders compact overview (**bold**), Profile Page CTA, and Wikipedia link', () => {
  const { container } = render(
    <DetailPanel
      {...withProfile({
        status: 'profile',
        profile: {
          overview: 'Rose from **artillery officer** to emperor.',
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Napoleon',
        },
      })}
      onClose={() => {}}
    />,
  );

  expect(container.querySelector('strong')?.textContent).toBe(
    'artillery officer',
  );
  expect(container.querySelector('[aria-busy]')).toBeNull();
  expect(
    screen
      .getByRole('link', { name: /Open Profile Page/i })
      .getAttribute('href'),
  ).toBe('/69880/');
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
        { status: 'loading' },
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

test('shows a profile-in-progress notice for entities without a Profile, and hides it when a Profile summary is shown', () => {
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
        profile: {
          overview: 'Overview.',
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Napoleon',
        },
      })}
      onClose={() => {}}
    />,
  );

  expect(
    screen.queryByRole('heading', { name: 'Profile in progress' }),
  ).toBeNull();
});
