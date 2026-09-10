import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { IconButton } from './IconButton';

/**
 * Modal — accessible dialog with overlay, focus trap, Escape close, and
 * backdrop click close. Body scroll is locked while open. Renders into a
 * portal so it's not affected by ancestor transforms/overflow.
 *
 * Props:
 *  - isOpen:        boolean — controls visibility
 *  - onClose:       () => void — called on Escape, backdrop click, or X click
 *  - title:         string — rendered in the header (also the aria-label)
 *  - description:   string — optional subtitle/description under the title
 *  - children:      ReactNode — body content
 *  - footer:        ReactNode — optional footer area (typically action buttons)
 *  - size:          'sm' | 'md' | 'lg' | 'xl'
 *  - hideClose:     boolean — hide the X button (e.g. for fullscreen forms)
 *  - closeOnBackdrop: boolean — default true
 *  - className:     string — extra classes on the dialog surface
 */
const SIZE_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export const Modal = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  hideClose = false,
  closeOnBackdrop = true,
  className = '',
}) => {
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  // Body scroll lock + focus restore
  useEffect(() => {
    if (!isOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    previousFocusRef.current = document.activeElement;

    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocusRef.current && previousFocusRef.current.focus) {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen]);

  // Escape key
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  // Initial focus + simple focus trap (Tab/Shift+Tab cycle)
  useEffect(() => {
    if (!isOpen) return undefined;
    const focusables = () =>
      dialogRef.current
        ? Array.from(
            dialogRef.current.querySelectorAll(
              'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          )
        : [];

    // Move focus to the dialog
    const t = setTimeout(() => {
      if (dialogRef.current) {
        const list = focusables();
        if (list.length > 0) {
          list[0].focus();
        } else {
          dialogRef.current.focus();
        }
      }
    }, 10);

    const onKeyDown = (e) => {
      if (e.key !== 'Tab') return;
      const list = focusables();
      if (list.length === 0) {
        e.preventDefault();
        dialogRef.current?.focus();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const onBackdropClick = (e) => {
    if (!closeOnBackdrop) return;
    if (e.target === e.currentTarget) onClose?.();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onMouseDown={onBackdropClick}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Dialog'}
        tabIndex={-1}
        className={`app-elevated w-full ${SIZE_CLASSES[size] || SIZE_CLASSES.md} max-h-[90vh] flex flex-col overflow-hidden focus:outline-none`}
      >
        {(title || !hideClose) && (
          <header className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[var(--border-subtle)]">
            <div className="min-w-0">
              {title && (
                <h2 className="text-base font-semibold text-[var(--text-primary)] truncate">
                  {title}
                </h2>
              )}
              {description && (
                <p className="mt-1 text-xs text-[var(--text-muted)]">{description}</p>
              )}
            </div>
            {!hideClose && (
              <IconButton
                ariaLabel="Close dialog"
                onClick={onClose}
                size="sm"
                variant="ghost"
                className="-mt-1 -mr-1"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </IconButton>
            )}
          </header>
        )}

        <div className={`flex-1 overflow-y-auto custom-scrollbar px-5 py-4 text-sm text-[var(--text-primary)] ${className}`}>
          {children}
        </div>

        {footer && (
          <footer className="px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-sunken)] flex items-center justify-end gap-2">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body
  );
};
