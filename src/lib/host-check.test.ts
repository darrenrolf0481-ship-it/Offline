import { describe, expect, it } from 'vitest';
import { hostnameOf, isAllowedHost } from '../../lib/host-check';

describe('hostnameOf', () => {
  it('strips the port and lowercases', () => {
    expect(hostnameOf('LocalHost:3005')).toBe('localhost');
  });

  it('unwraps bracketed IPv6', () => {
    expect(hostnameOf('[::1]:3005')).toBe('::1');
  });

  it('rejects malformed headers', () => {
    expect(hostnameOf('')).toBeNull();
    expect(hostnameOf('[::1')).toBeNull();
    expect(hostnameOf('a:b:c')).toBeNull();
    expect(hostnameOf('host:port')).toBeNull();
  });
});

describe('isAllowedHost', () => {
  it('always allows localhost, *.localhost and IP literals', () => {
    for (const host of [
      'localhost:3005',
      'hub.localhost',
      '127.0.0.1:3005',
      '192.168.1.20:3005',
      '[::1]:3005',
    ]) {
      expect(isAllowedHost(host, []), host).toBe(true);
    }
  });

  it('refuses an unlisted hostname, which is what DNS rebinding sends', () => {
    expect(isAllowedHost('attacker.example:3005', [])).toBe(false);
    expect(isAllowedHost('localhost.attacker.example', [])).toBe(false);
  });

  it('refuses a missing Host header', () => {
    expect(isAllowedHost(undefined, [])).toBe(false);
  });

  it('allows listed hostnames, with a leading dot covering subdomains', () => {
    expect(isAllowedHost('phone.lan:3005', ['phone.lan'])).toBe(true);
    expect(isAllowedHost('Phone.LAN.', ['phone.lan'])).toBe(true);
    expect(isAllowedHost('a.phone.lan', ['phone.lan'])).toBe(false);
    expect(isAllowedHost('a.tunnel.dev', ['.tunnel.dev'])).toBe(true);
    expect(isAllowedHost('tunnel.dev', ['.tunnel.dev'])).toBe(true);
    expect(isAllowedHost('eviltunnel.dev', ['.tunnel.dev'])).toBe(false);
  });
});
