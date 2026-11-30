import { useEffect, useRef, useState } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';

/** Tailwind's `lg` breakpoint. */
const DESKTOP_QUERY = '(min-width: 1024px)';

/** The id the menu button points at with `aria-controls`. */
export const DRAWER_ID = 'app-navigation';

/** The drawer heading, used as the accessible name of the open mobile dialog. */
export const DRAWER_TITLE_ID = 'app-navigation-title';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]';

function getFocusable(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => element.getClientRects().length > 0
  );
}

/**
 * The sidebar is permanent on desktop and a drawer below it; framer's animate values
 * have to follow the viewport, because inline transform/width always win over the
 * `lg:` classes.
 */
function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia(DESKTOP_QUERY).matches);

  useEffect(() => {
    const query = window.matchMedia(DESKTOP_QUERY);
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    setIsDesktop(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

type DrawerChrome = {
  isDesktop: boolean;
  isDrawerHidden: boolean;
  isDrawerModal: boolean;
  drawerRef: RefObject<HTMLElement | null>;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  /** Everything the drawer element needs: its id, inert state and dialog semantics. */
  drawerProps: {
    id: string;
    inert: boolean;
    'aria-hidden': true | undefined;
    role: 'dialog' | undefined;
    'aria-modal': true | undefined;
    'aria-labelledby': string | undefined;
  };
};

/**
 * Owns the drawer's responsive state, the inert flags and the modal focus behaviour:
 * focus starts inside the drawer, Tab and Shift+Tab cycle within it, Escape closes it,
 * and closing hands focus back to the menu button.
 */
export function useDrawer(
  isSidebarOpen: boolean,
  setIsSidebarOpen: Dispatch<SetStateAction<boolean>>
): DrawerChrome {
  const isDesktop = useIsDesktop();
  // Off-canvas is only a visual state: without `inert` the closed drawer keeps its buttons
  // in the tab order and in the accessibility tree. While the open drawer covers the page,
  // the page behind it is inert instead.
  const isDrawerHidden = !isDesktop && !isSidebarOpen;
  const isDrawerModal = !isDesktop && isSidebarOpen;

  const drawerProps = {
    id: DRAWER_ID,
    inert: isDrawerHidden,
    'aria-hidden': isDrawerHidden ? (true as const) : undefined,
    role: isDrawerModal ? ('dialog' as const) : undefined,
    'aria-modal': isDrawerModal ? (true as const) : undefined,
    'aria-labelledby': isDrawerModal ? DRAWER_TITLE_ID : undefined,
  };

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const wasDrawerOpenRef = useRef(false);

  useEffect(() => {
    if (!isDrawerModal) {
      if (wasDrawerOpenRef.current) menuButtonRef.current?.focus();
      wasDrawerOpenRef.current = false;
      return;
    }

    wasDrawerOpenRef.current = true;
    const drawer = drawerRef.current;
    getFocusable(drawer)[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsSidebarOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = getFocusable(drawer);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const insideDrawer = !!(drawer && active && drawer.contains(active));

      if (event.shiftKey) {
        if (!insideDrawer || active === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!insideDrawer || active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isDrawerModal, setIsSidebarOpen]);

  return { isDesktop, isDrawerHidden, isDrawerModal, drawerRef, menuButtonRef, drawerProps };
}
