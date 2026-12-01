import { useEffect, useRef, useState, type RefObject } from 'react';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]';

/**
 * Dialogs currently mounted, in stacking order. Settings can open the model download on
 * top of itself, so every Escape/Tab handler has to defer to the topmost one — otherwise
 * one Escape closes both, and Tab fights over focus.
 */
const openDialogs: HTMLElement[] = [];

/** Called whenever the stack changes, so every open dialog can recompute whether it is covered. */
const stackListeners = new Set<() => void>();

function isTopmost(dialog: HTMLElement | null): boolean {
  return !!dialog && openDialogs[openDialogs.length - 1] === dialog;
}

function notifyStack() {
  stackListeners.forEach((notify) => notify());
}

function getFocusable(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => element.getClientRects().length > 0
  );
}

type ModalDialogOptions = {
  onClose: () => void;
  /** id of the heading that names the dialog. */
  titleId: string;
  /** false while an in-flight action (a model pull, an import) must not be interrupted. */
  dismissable?: boolean;
};

export type ModalDialogChrome = {
  dialogRef: RefObject<HTMLDivElement | null>;
  /** Everything the dialog element needs; the ref is passed separately. */
  dialogProps: {
    role: 'dialog';
    'aria-modal': true | undefined;
    'aria-labelledby': string;
    tabIndex: -1;
    inert: boolean;
    'aria-hidden': true | undefined;
  };
};

/**
 * The modal half of the drawer's accessible chrome: the dialog names itself, focus starts
 * inside it, Tab and Shift+Tab cycle within it, Escape closes it when the modal allows it,
 * and unmounting hands focus back to whatever was focused before it opened.
 */
export function useModalDialog({
  onClose,
  titleId,
  dismissable = true,
}: ModalDialogOptions): ModalDialogChrome {
  const dialogRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const coveredFocusRef = useRef<HTMLElement | null>(null);
  const wasCoveredRef = useRef(false);
  const [isCovered, setIsCovered] = useState(false);
  const onCloseRef = useRef(onClose);
  const dismissableRef = useRef(dismissable);

  useEffect(() => {
    onCloseRef.current = onClose;
    dismissableRef.current = dismissable;
  });

  useEffect(() => {
    restoreFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialog = dialogRef.current;
    if (!dialog) return;

    const syncCovered = () => {
      const covered = !isTopmost(dialog);
      // Capture the control that is about to be sealed off, before the dialog above
      // moves focus into itself, so closing the top one can come back here.
      if (covered) {
        const active = document.activeElement;
        if (active instanceof HTMLElement && dialog.contains(active)) {
          coveredFocusRef.current = active;
        }
      }
      setIsCovered(covered);
    };
    openDialogs.push(dialog);
    stackListeners.add(syncCovered);
    notifyStack();
    (getFocusable(dialog)[0] ?? dialog)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      // A dialog underneath the topmost one must not react to its keyboard.
      if (!isTopmost(dialogRef.current)) return;
      if (event.key === 'Escape') {
        if (!dismissableRef.current) return;
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = getFocusable(dialogRef.current);
      if (focusable.length === 0) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const inside = !!(dialogRef.current && active && dialogRef.current.contains(active));

      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      stackListeners.delete(syncCovered);
      const index = openDialogs.indexOf(dialog);
      if (index !== -1) openDialogs.splice(index, 1);
      notifyStack();
      restoreFocusRef.current?.focus();
    };
  }, []);

  // A covered dialog is inert and hidden from assistive tech; when the dialog above it
  // closes, focus goes back to the control that was focused inside it. That has to wait
  // for the re-render that clears `inert`, which is why it lives in its own effect.
  useEffect(() => {
    const wasCovered = wasCoveredRef.current;
    wasCoveredRef.current = isCovered;

    if (!isCovered && wasCovered) {
      coveredFocusRef.current?.focus();
      coveredFocusRef.current = null;
    }
  }, [isCovered]);

  return {
    dialogRef,
    dialogProps: {
      role: 'dialog',
      // Only the topmost dialog claims modality; a covered one is inert and hidden instead.
      'aria-modal': isCovered ? undefined : true,
      'aria-labelledby': titleId,
      tabIndex: -1,
      inert: isCovered,
      'aria-hidden': isCovered ? true : undefined,
    },
  };
}
