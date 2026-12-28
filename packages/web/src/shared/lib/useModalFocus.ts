import { type RefObject, useEffect, useRef } from 'react';

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function shouldSkipInert(el: Element): boolean {
  return (
    el.hasAttribute('data-modal-backdrop') ||
    el.getAttribute('aria-expanded') === 'true'
  );
}

// Marks every sibling branch outside `panel` as inert so screen-reader browse
// mode and focus stay confined to the modal, returning a cleanup restorer.
function makeBackgroundInert(panel: HTMLElement): () => void {
  const modified: Array<{
    el: HTMLElement;
    prevInert: boolean;
    prevAriaHidden: string | null;
  }> = [];
  let node: HTMLElement | null = panel;
  while (node && node !== document.body) {
    const parent: HTMLElement | null = node.parentElement;
    if (!parent) break;
    for (const sibling of parent.children) {
      if (
        sibling === node ||
        !(sibling instanceof HTMLElement) ||
        shouldSkipInert(sibling)
      ) {
        continue;
      }
      if (!sibling.inert) {
        modified.push({
          el: sibling,
          prevInert: sibling.inert,
          prevAriaHidden: sibling.getAttribute('aria-hidden'),
        });
        sibling.inert = true;
        sibling.setAttribute('aria-hidden', 'true');
      }
    }
    node = parent;
  }
  return () => {
    for (const { el, prevInert, prevAriaHidden } of modified) {
      el.inert = prevInert;
      if (prevAriaHidden === null) el.removeAttribute('aria-hidden');
      else el.setAttribute('aria-hidden', prevAriaHidden);
    }
  };
}

// For a surface that promises `aria-modal="true"`: moves focus to
// `initialFocusRef` on open, traps Tab/Shift+Tab inside `panelRef`, marks
// background branches inert, calls `onClose` on Escape, and gives focus back
// to whatever held it before.
export function useModalFocus({
  isOpen,
  panelRef,
  initialFocusRef,
  onClose,
}: {
  isOpen: boolean;
  panelRef: RefObject<HTMLElement | null>;
  initialFocusRef: RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    const restoreInert = panelRef.current
      ? makeBackgroundInert(panelRef.current)
      : undefined;
    initialFocusRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusable =
        panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      restoreInert?.();
      previouslyFocusedRef.current?.focus();
    };
  }, [isOpen, onClose, panelRef, initialFocusRef]);
}
