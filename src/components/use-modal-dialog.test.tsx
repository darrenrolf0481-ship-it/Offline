// @vitest-environment jsdom
import { act, useState, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useModalDialog } from './use-modal-dialog';

const TITLE_ID = 'test-dialog-title';

function Dialog({ onClose, dismissable = true }: { onClose: () => void; dismissable?: boolean }) {
  const { dialogProps, dialogRef } = useModalDialog({ onClose, titleId: TITLE_ID, dismissable });
  return (
    <div ref={dialogRef} {...dialogProps}>
      <h2 id={TITLE_ID}>System Configuration</h2>
      <button>Close</button>
      <input aria-label="Endpoint" />
    </div>
  );
}

/** A trigger outside the dialog, so focus restore has somewhere to go. */
function Host({ dismissable = true, onClose }: { dismissable?: boolean; onClose?: () => void }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button id="trigger" onClick={() => setIsOpen(true)}>
        Open settings
      </button>
      {isOpen && <Dialog onClose={onClose ?? (() => setIsOpen(false))} dismissable={dismissable} />}
    </>
  );
}

let container: HTMLDivElement;
let root: Root;

const dialog = () => document.querySelector('[role="dialog"]') as HTMLElement;
const trigger = () => document.getElementById('trigger') as HTMLButtonElement;
const controls = () => Array.from(dialog().querySelectorAll<HTMLElement>('button, input'));

function render(ui: ReactElement) {
  act(() => root.render(ui));
}

function open() {
  act(() => trigger().click());
}

function press(key: string, shiftKey = false) {
  act(() => {
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })
    );
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom reports every element as zero-sized, which the hook's visibility filter drops.
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([
    { width: 10, height: 10 },
  ] as unknown as DOMRectList);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe('useModalDialog', () => {
  it('names the dialog and starts focus inside it', () => {
    render(<Host />);
    trigger().focus();
    open();

    expect(dialog().getAttribute('role')).toBe('dialog');
    expect(dialog().getAttribute('aria-modal')).toBe('true');
    expect(dialog().getAttribute('aria-labelledby')).toBe(TITLE_ID);
    expect(document.getElementById(TITLE_ID)?.textContent).toBe('System Configuration');
    expect(document.activeElement).toBe(controls()[0]);
  });

  it('wraps Tab from the last control back to the first and Shift+Tab the other way', () => {
    render(<Host />);
    open();

    act(() => controls().at(-1)!.focus());
    press('Tab');
    expect(document.activeElement).toBe(controls()[0]);

    act(() => controls()[0].focus());
    press('Tab', true);
    expect(document.activeElement).toBe(controls().at(-1));
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    open();

    press('Escape');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ignores Escape while the dialog is not dismissable', () => {
    const onClose = vi.fn();
    render(<Host dismissable={false} onClose={onClose} />);
    open();

    press('Escape');

    expect(onClose).not.toHaveBeenCalled();
    expect(dialog()).not.toBeNull();
  });

  it('only lets the topmost dialog handle Escape when two are stacked', () => {
    const onInnerClose = vi.fn();
    render(
      <>
        <Dialog onClose={vi.fn()} />
        <Dialog onClose={onInnerClose} />
      </>
    );

    press('Escape');

    expect(onInnerClose).toHaveBeenCalledTimes(1);
  });

  it('returns focus to the trigger when it closes', () => {
    render(<Host />);
    trigger().focus();
    open();
    expect(document.activeElement).not.toBe(trigger());

    press('Escape');

    expect(document.activeElement).toBe(trigger());
  });
});
