// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useLiveAnnouncement } from './use-live-announcer';

function Harness({ text, delay }: { text: string; delay?: number }) {
  const announcement = useLiveAnnouncement(text, delay);
  return <span data-testid="announcement">{announcement}</span>;
}

let container: HTMLDivElement;
let root: Root;

const output = () => container.querySelector('[data-testid="announcement"]')!.textContent;

function render(text: string, delay = 500) {
  act(() => root.render(<Harness text={text} delay={delay} />));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe('useLiveAnnouncement', () => {
  it('holds the text back until it settles, then announces it', () => {
    render('Partial');
    expect(output()).toBe('');

    act(() => vi.advanceTimersByTime(300));
    expect(output()).toBe('');

    act(() => vi.advanceTimersByTime(200));
    expect(output()).toBe('Partial');
  });

  it('restarts the wait when more tokens arrive', () => {
    render('Hel');
    act(() => vi.advanceTimersByTime(400));
    render('Hello');
    act(() => vi.advanceTimersByTime(400));
    expect(output()).toBe('');

    act(() => vi.advanceTimersByTime(100));
    expect(output()).toBe('Hello');
  });

  it('announces an error as soon as it stops changing', () => {
    render('Error connecting to local engine: fetch failed', 100);
    act(() => vi.advanceTimersByTime(100));
    expect(output()).toBe('Error connecting to local engine: fetch failed');
  });

  it('clears the announcement when the text goes away', () => {
    render('Done', 100);
    act(() => vi.advanceTimersByTime(100));
    expect(output()).toBe('Done');

    render('', 100);
    act(() => vi.advanceTimersByTime(100));
    expect(output()).toBe('');
  });
});
