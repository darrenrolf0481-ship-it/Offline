/**
 * Stable context hash for the avoidance map.
 *
 * `btoa()` throws on any character outside latin1 (emoji, accented or CJK text),
 * which used to break the chat send path before the request was even attempted.
 * This walks the UTF-8 bytes instead, so every string hashes.
 */
export function hashContext(text: string, length = 16): string {
  const bytes = new TextEncoder().encode(text);

  // Two independent FNV-1a passes keep short hashes from colliding on similar prompts.
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    h1 = Math.imul(h1 ^ bytes[i], 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ bytes[i], 0x85ebca6b) >>> 0;
    h2 = (h2 ^ (h2 >>> 13)) >>> 0;
  }

  const digest = h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  return digest.slice(0, Math.max(4, length));
}
