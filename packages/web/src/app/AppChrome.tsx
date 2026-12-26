import {
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useState,
} from 'react';
import { trackEvent } from '../shared/lib/track-event';

// Paints nothing until opened; lazy-loading keeps its code out of the
// bundle that must parse and execute before the initial paint.
const HelpPanel = lazy(() =>
  import('../widgets/help-panel').then((mod) => ({
    default: mod.HelpPanel,
  })),
);

export interface AppChromeProps {
  children: (openHelp: () => void) => ReactNode;
}

// Combined Help & About modal state and '?' keyboard shortcut on the Global Timeline.
export function AppChrome({ children }: AppChromeProps) {
  const [isHelpOpen, setIsHelpOpen] = useState(false);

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
          <HelpPanel isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
        )}
      </Suspense>
    </>
  );
}
