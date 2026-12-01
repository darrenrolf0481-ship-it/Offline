/**
 * Client for the local hub API.
 *
 * Every state-changing route on the Express hub requires the `X-Hub-Token`
 * header. The token is injected into the served HTML at runtime (see server.ts),
 * so it never lives in source or in the bundle.
 */

declare global {
  interface Window {
    __HUB_TOKEN__?: string;
  }
}

export function hubHeaders(init?: HeadersInit): Headers {
  const headers = new Headers(init);
  const token = typeof window === 'undefined' ? undefined : window.__HUB_TOKEN__;
  if (token) headers.set('X-Hub-Token', token);
  return headers;
}

export async function hubFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = hubHeaders(init.headers);
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
