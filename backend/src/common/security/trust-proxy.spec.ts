import {
  applyTrustProxySetting,
  getClientIp,
  parseTrustProxy,
} from './trust-proxy';
import {
  matchesIpAllowlist,
  normalizeClientIp,
  parseNetworkEntry,
} from './net-utils';

describe('trust proxy y utilidades de IP', () => {
  it('sin TRUST_PROXY no confía en ningún proxy (lista vacía)', () => {
    expect(parseTrustProxy(undefined)).toEqual([]);
    expect(parseTrustProxy('')).toEqual([]);
    expect(parseTrustProxy('   ')).toEqual([]);
  });

  it('acepta solo listas de IPs/CIDR de proxies confiables', () => {
    expect(parseTrustProxy('10.88.0.2/32, 127.0.0.1')).toEqual([
      '10.88.0.2/32',
      '127.0.0.1',
    ]);
    expect(parseTrustProxy('fc00::/7, ::1/128')).toHaveLength(2);
    expect(parseTrustProxy('172.24.0.0/16')).toEqual(['172.24.0.0/16']);
  });

  it('rechaza conteos de saltos y configuraciones que confiarían en cualquier origen', () => {
    for (const invalid of [
      '0',
      '1',
      '2',
      '-1',
      '21',
      'true',
      '*',
      '0.0.0.0/0',
      '::/0',
      '999.1.1.1',
      '10.0.0.0/33',
    ]) {
      expect(() => parseTrustProxy(invalid)).toThrow();
    }
  });

  it('configura trust proxy en false cuando no hay proxies confiables', () => {
    const set = jest.fn();
    const instance = { set };
    applyTrustProxySetting(instance, undefined);
    expect(set).toHaveBeenCalledWith('trust proxy', false);
    set.mockClear();
    applyTrustProxySetting(instance, '127.0.0.1/32');
    expect(set).toHaveBeenCalledWith('trust proxy', ['127.0.0.1/32']);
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
