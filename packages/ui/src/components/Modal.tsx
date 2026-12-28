import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { useUiText } from '../UiLocale';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  variant?: 'center' | 'bottomSheet';
  className?: string;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Open dialogs, the newest last. Only the newest answers the keyboard. */
const openPanels: HTMLElement[] = [];

/** Moves focus into the dialog, keeps Tab inside it, and gives focus back when it closes. */
function useDialogFocus(isOpen: boolean, onClose: () => void) {
  const panelRef = useRef<HTMLDivElement>(null);
  // Callers pass a new function on every render. Kept here, it does not restart the effect below,
  // which would move focus on every key press.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Read while rendering: a child with autoFocus takes focus before the effect runs
  const openerRef = useRef<Element | null>(null);
  const wasOpen = useRef(false);
  if (isOpen !== wasOpen.current) {
    wasOpen.current = isOpen;
    if (isOpen && typeof document !== 'undefined') openerRef.current = document.activeElement;
  }

  useEffect(() => {
    const panel = panelRef.current;
    if (!isOpen || !panel) return;

    const isInside = () => panel.contains(document.activeElement);
    // When this dialog replaces another, that one has just given focus back to its own opener
    const opener =
      isInside() || document.activeElement === document.body
        ? openerRef.current
        : document.activeElement;
    if (!isInside()) panel.focus();

    openPanels.push(panel);
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (openPanels[openPanels.length - 1] !== panel) return;
      if (e.key === 'Escape') {
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const stops = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (element) => element.getClientRects().length > 0
      );
      const first = stops[0];
      const last = stops[stops.length - 1];
      const active = document.activeElement;
      if (!first || !last) {
        e.preventDefault();
        panel.focus();
      } else if (e.shiftKey && (active === first || active === panel || !isInside())) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !isInside())) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      openPanels.splice(openPanels.indexOf(panel), 1);
      if (openPanels.length === 0) document.body.style.overflow = '';
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [isOpen]);

  return panelRef;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  variant = 'center',
  className = '',
}) => {
  const panelRef = useDialogFocus(isOpen, onClose);
  const id = useId();
  const text = useUiText();

  if (!isOpen) return null;

  const isSheet = variant === 'bottomSheet';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm transition-all duration-200"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? `${id}-title` : undefined}
        aria-describedby={description ? `${id}-description` : undefined}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`w-full bg-app-card text-content-primary shadow-3 border border-stroke-subtle flex flex-col transition-all duration-200 focus:outline-none max-h-[90vh] overflow-hidden
          ${
            isSheet
              ? 'rounded-t-2xl sm:rounded-2xl max-w-lg mt-auto sm:my-auto'
              : 'rounded-xl max-w-lg mx-4'
          }
          ${className}
        `}
      >
        {/* Bottom sheet drag handle indicator */}
        {isSheet && (
          <div className="w-12 h-1.5 bg-app-elevated rounded-full mx-auto mt-3 sm:hidden" />
        )}

        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-stroke-subtle">
          <div>
            {title && (
              <h2 id={`${id}-title`} className="text-lg font-bold leading-tight">
                {title}
              </h2>
            )}
            {description && (
              <p id={`${id}-description`} className="text-sm text-content-secondary mt-0.5">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-my-2 -mr-2 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-content-secondary hover:text-content-primary hover:bg-app-tinted transition-colors cursor-pointer"
            aria-label={text('বন্ধ করুন', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex-1">{children}</div>

        {footer && (
          <div className="p-4 sm:p-5 bg-app-elevated border-t border-stroke-subtle flex items-center justify-end gap-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
