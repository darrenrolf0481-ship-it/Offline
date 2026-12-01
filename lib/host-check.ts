/**
 * Host header allow-list, enforced by Express in every mode.
 *
 * The hub hands its token to whoever loads the page. Without this check, a website
 * can DNS-rebind its own hostname to 127.0.0.1, load the page same-origin, read the
 * token and drive the API. Rebinding always arrives with the attacker's hostname in
 * the Host header, so refusing unknown hostnames closes it.
 *
 * Same rules as Vite's `server.allowedHosts`: localhost, `*.localhost` and IP literals
 * are always allowed (so LAN access by IP keeps working); anything else must be
 * listed. An entry starting with `.` also allows every subdomain.
 */
import net from 'net';

/** Hostname part of a Host header, lowercased, without port or brackets. */
export function hostnameOf(hostHeader: string): string | null {
  const host = hostHeader.trim().toLowerCase();
  if (!host) return null;

  if (host.startsWith('[')) {
    const end = host.indexOf(']');
    if (end === -1) return null;
    const rest = host.slice(end + 1);
    if (rest && !/^:\d+$/.test(rest)) return null;
    return host.slice(1, end);
  }

  const colon = host.indexOf(':');
  if (colon !== -1) {
    // A bare IPv6 literal without brackets is not a valid Host header.
    if (host.indexOf(':', colon + 1) !== -1) return null;
    if (!/^\d+$/.test(host.slice(colon + 1))) return null;
    return host.slice(0, colon).replace(/\.$/, '') || null;
  }
  return host.replace(/\.$/, '') || null;
}

export function isAllowedHost(hostHeader: string | undefined, allowedHosts: string[]): boolean {
  if (!hostHeader) return false;
  const hostname = hostnameOf(hostHeader);
  if (!hostname) return false;

  if (hostname === 'localhost' || hostname.endsWith('.localhost')) return true;
  if (net.isIP(hostname) !== 0) return true;

  return allowedHosts.some((entry) => {
    const allowed = entry.trim().toLowerCase().replace(/\.$/, '');
    if (!allowed) return false;
    if (allowed.startsWith('.')) {
      return hostname === allowed.slice(1) || hostname.endsWith(allowed);
    }
    return hostname === allowed;
  });
}
