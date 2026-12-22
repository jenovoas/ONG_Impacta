import { getClientIp, parseTrustProxy } from './trust-proxy';
import {
  matchesIpAllowlist,
  normalizeClientIp,
  parseNetworkEntry,
} from './net-utils';

describe('trust proxy y utilidades de IP', () => {
  it('TRUST_PROXY vacío usa 1 salto por defecto', () => {
    expect(parseTrustProxy(undefined)).toBe(1);
    expect(parseTrustProxy('')).toBe(1);
    expect(parseTrustProxy('   ')).toBe(1);
  });

  it('acepta número de saltos o lista de IPs/CIDR', () => {
    expect(parseTrustProxy('2')).toBe(2);
    expect(parseTrustProxy('0')).toBe(0);
    expect(parseTrustProxy('10.88.0.2/32, 127.0.0.1')).toEqual([
      '10.88.0.2/32',
      '127.0.0.1',
    ]);
    expect(parseTrustProxy('fc00::/7, ::1/128')).toHaveLength(2);
  });

  it('rechaza configuraciones que confiarían en cualquier origen', () => {
    for (const invalid of [
      'true',
      '*',
      '0.0.0.0/0',
      '::/0',
      '999.1.1.1',
      '10.0.0.0/33',
      '-1',
      '21',
    ]) {
      expect(() => parseTrustProxy(invalid)).toThrow();
    }
  });

  it('normaliza IPv4 mapeada y prioriza req.ip sobre socket', () => {
    expect(normalizeClientIp('::ffff:203.0.113.9')).toBe('203.0.113.9');
    expect(normalizeClientIp(' 2001:db8::1%eth0 ')).toBe('2001:db8::1');
    expect(
      getClientIp({
        ip: '198.51.100.7',
        socket: { remoteAddress: '127.0.0.1' },
      }),
    ).toBe('198.51.100.7');
    expect(getClientIp({ socket: { remoteAddress: '::ffff:127.0.0.1' } })).toBe(
      '127.0.0.1',
    );
  });

  it('compara IPs y CIDR IPv4/IPv6', () => {
    expect(matchesIpAllowlist('127.0.0.1', '127.0.0.0/8')).toBe(true);
    expect(matchesIpAllowlist('::ffff:10.20.30.40', '10.0.0.0/8')).toBe(true);
    expect(matchesIpAllowlist('203.0.113.5', '10.0.0.0/8')).toBe(false);
    expect(matchesIpAllowlist('2001:db8::1', '2001:db8::/32')).toBe(true);
    expect(matchesIpAllowlist('2001:db9::1', '2001:db8::/32')).toBe(false);
    expect(matchesIpAllowlist('127.0.0.1', 'invalid,10.0.0.0/8')).toBe(false);
    expect(matchesIpAllowlist('127.0.0.1', '0.0.0.0/0')).toBe(false);
    expect(parseNetworkEntry('not-an-ip')).toBeNull();
  });
});
