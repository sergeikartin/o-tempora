import {
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useState,
} from 'react';
import { trackEvent } from '../shared/lib/track-event';

// Both paint nothing until opened; lazy-loading keeps their code out of the
// bundle that must parse and execute before the initial paint.
const AboutPanel = lazy(() =>
  import('../widgets/about-panel').then((mod) => ({
    default: mod.AboutPanel,
  })),
);
const HelpPanel = lazy(() =>
  import('../widgets/help-panel').then((mod) => ({
    default: mod.HelpPanel,
  })),
);

export interface AppChromeProps {
  children: (openHelp: () => void) => ReactNode;
}

// Shared Help/About modal state and '?' keyboard shortcut across the Timeline
// and Profile Page entry points.
export function AppChrome({ children }: AppChromeProps) {
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);

  const openHelp = useCallback(() => {
    setIsHelpOpen(true);
    trackEvent('help_open', { via: 'link' });
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey)
        return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      )
        return;
      if (document.querySelector('[aria-modal="true"]')) return;
      setIsHelpOpen(true);
      trackEvent('help_open', { via: 'key' });
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <>
      {children(openHelp)}
      <Suspense fallback={null}>
        {isHelpOpen && (
          <HelpPanel
            isOpen={isHelpOpen}
            onClose={() => setIsHelpOpen(false)}
            onOpenAbout={() => {
              setIsHelpOpen(false);
              setIsAboutOpen(true);
              trackEvent('about_open');
            }}
          />
        )}
        {isAboutOpen && (
          <AboutPanel
            isOpen={isAboutOpen}
            onClose={() => setIsAboutOpen(false)}
          />
        )}
      </Suspense>
    </>
  );
}
