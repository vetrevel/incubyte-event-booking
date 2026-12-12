import { X } from 'lucide-react';
import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
} from 'react';

export interface ModalProps {
  title: string;
  onClose: () => void;
  busy: boolean;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) {
    return [];
  }
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter(
    (element) =>
      !element.hasAttribute('hidden') &&
      element.getAttribute('aria-hidden') !== 'true' &&
      !element.closest('[hidden]') &&
      !element.closest('[aria-hidden="true"]'),
  );
}

function isElementDisabled(element: HTMLElement): boolean {
  if ('disabled' in element && Boolean((element as HTMLButtonElement).disabled)) {
    return true;
  }
  try {
    return element.matches(':disabled');
  } catch {
    return false;
  }
}

export function Modal({
  title,
  onClose,
  busy,
  fallbackFocusRef,
  children,
}: ModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(busy);
  const onCloseRef = useRef(onClose);
  const fallbackFocusRefHolder = useRef(fallbackFocusRef);

  busyRef.current = busy;
  onCloseRef.current = onClose;
  fallbackFocusRefHolder.current = fallbackFocusRef;

  useEffect(() => {
    const previousActiveElement =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const dialogElement = dialogRef.current;
    const initialFocusables = getFocusableElements(dialogElement);
    if (initialFocusables.length > 0) {
      initialFocusables[0].focus();
    } else {
      dialogElement?.focus();
    }

    function handleKeyDown(keyEvent: KeyboardEvent) {
      if (keyEvent.key === 'Escape') {
        if (!busyRef.current) {
          onCloseRef.current();
        }
        return;
      }

      if (keyEvent.key !== 'Tab') {
        return;
      }

      const currentDialog = dialogRef.current;
      if (!currentDialog) {
        return;
      }

      const focusables = getFocusableElements(currentDialog);
      if (focusables.length === 0) {
        keyEvent.preventDefault();
        currentDialog.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (keyEvent.shiftKey) {
        if (
          active === first ||
          active === currentDialog ||
          !currentDialog.contains(active)
        ) {
          keyEvent.preventDefault();
          last.focus();
        }
      } else if (active === last || !currentDialog.contains(active)) {
        keyEvent.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;

      if (
        previousActiveElement &&
        previousActiveElement.isConnected &&
        document.contains(previousActiveElement) &&
        !isElementDisabled(previousActiveElement)
      ) {
        previousActiveElement.focus();
      } else if (
        fallbackFocusRefHolder.current?.current &&
        fallbackFocusRefHolder.current.current.isConnected
      ) {
        fallbackFocusRefHolder.current.current.focus();
      }
    };
  }, []);

  function handleBackdropClick(clickEvent: MouseEvent<HTMLDivElement>) {
    if (clickEvent.target === clickEvent.currentTarget && !busy) {
      onClose();
    }
  }

  return (
    <div
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 py-6"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl focus:outline-none"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-lg font-bold text-slate-900">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
