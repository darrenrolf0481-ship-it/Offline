// @vitest-environment jsdom
import { act, useState } from 'react';
import type { ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DRAWER_ID, DRAWER_TITLE_ID, useDrawer } from './use-drawer';

/** The smallest stand-in for the shell: menu button, drawer and the page behind it. */
function DrawerHarness({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(initiallyOpen);
  const { drawerProps, drawerRef, isDrawerModal, menuButtonRef } = useDrawer(
    isSidebarOpen,
    setIsSidebarOpen
  );

  return (
    <>
      <button ref={menuButtonRef} aria-label="Open navigation menu" aria-expanded={isSidebarOpen}>
        Menu
      </button>
      <aside ref={drawerRef} {...drawerProps}>
        <h1 id={DRAWER_TITLE_ID}>Offline Hub</h1>
        <button>Dashboard</button>
        <button>System Config</button>
      </aside>
      <main inert={isDrawerModal}>
        <button>Behind the drawer</button>
      </main>
    </>
  );
}

let container: HTMLDivElement;
let root: Root;

function stubMatchMedia(matches: boolean) {
  window.matchMedia = vi.fn().mockImplementation(
    (query: string) =>
      ({
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList
  );
}

function render(ui: ReactElement) {
  act(() => root.render(ui));
}

function press(key: string, shiftKey = false) {
  act(() => {
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })
    );
  });
}

const drawer = () => document.getElementById(DRAWER_ID) as HTMLElement;
const menuButton = () =>
  document.querySelector('button[aria-label="Open navigation menu"]') as HTMLButtonElement;
const items = () => Array.from(drawer().querySelectorAll<HTMLButtonElement>('button'));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom reports every element as zero-sized, which the hook's visibility filter drops.
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([
    { width: 10, height: 10 },
  ] as unknown as DOMRectList);
  stubMatchMedia(false);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe('useDrawer', () => {
  it('exposes dialog semantics and focuses the first item when the mobile drawer is open', () => {
    render(<DrawerHarness initiallyOpen />);

    expect(drawer().getAttribute('role')).toBe('dialog');
    expect(drawer().getAttribute('aria-modal')).toBe('true');
    expect(drawer().getAttribute('aria-labelledby')).toBe(DRAWER_TITLE_ID);
    expect(document.getElementById(DRAWER_TITLE_ID)?.textContent).toBe('Offline Hub');
    expect(drawer().hasAttribute('inert')).toBe(false);
    expect(document.querySelector('main')?.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(items()[0]);
  });

  it('wraps Tab from the last item back to the first', () => {
    render(<DrawerHarness initiallyOpen />);
    items().at(-1)!.focus();

    press('Tab');

    expect(document.activeElement).toBe(items()[0]);
  });

  it('wraps Shift+Tab from the first item to the last', () => {
    render(<DrawerHarness initiallyOpen />);
    items()[0].focus();

    press('Tab', true);

    expect(document.activeElement).toBe(items().at(-1));
  });

  it('closes on Escape and returns focus to the menu button', () => {
    render(<DrawerHarness initiallyOpen />);

    press('Escape');

    expect(drawer().hasAttribute('inert')).toBe(true);
    expect(drawer().getAttribute('aria-hidden')).toBe('true');
    expect(drawer().getAttribute('role')).toBeNull();
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(menuButton());
  });

  it('leaves the sidebar as a plain landmark on desktop', () => {
    stubMatchMedia(true);
    render(<DrawerHarness initiallyOpen />);

    expect(drawer().getAttribute('role')).toBeNull();
    expect(drawer().hasAttribute('inert')).toBe(false);
    expect(drawer().hasAttribute('aria-hidden')).toBe(false);
  });
});
