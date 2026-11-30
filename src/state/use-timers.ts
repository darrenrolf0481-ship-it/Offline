import { useEffect, useRef } from 'react';

/** Tracks pending `setTimeout` handles so a slice can clear them when it unmounts. */
export function useTimers() {
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach(clearTimeout);
      timers.length = 0;
    };
  }, []);

  const scheduleTimer = (fn: () => void, ms: number) => {
    timersRef.current.push(setTimeout(fn, ms));
  };

  return { scheduleTimer };
}
