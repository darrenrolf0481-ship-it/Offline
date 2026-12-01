import { useEffect, useState } from 'react';

/**
 * Text for a polite live region, held back until it stops changing.
 *
 * Streamed tokens arrive many times a second; announcing every chunk would make a screen
 * reader stutter through the middle of words. Waiting for the text to settle means one
 * announcement at the end of a reply, and an error (which stops changing immediately) is
 * announced just as quickly.
 */
export function useLiveAnnouncement(text: string, delayMs = 800): string {
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    if (!text) {
      setAnnouncement('');
      return;
    }
    const timer = setTimeout(() => setAnnouncement(text), delayMs);
    return () => clearTimeout(timer);
  }, [text, delayMs]);

  return announcement;
}
