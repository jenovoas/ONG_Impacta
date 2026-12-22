import { isIP } from 'net';

export interface ParsedNetwork {
  family: 4 | 6;
  network: bigint;
  prefix: number;
}

function stripIpv4Mapped(value: string): string {
  const lower = value.toLowerCase();
  if (lower.startsWith('::ffff:')) {
    const candidate = value.slice(7);
    if (isIP(candidate) === 4) return candidate;
  }
  return value;
}

export function normalizeClientIp(raw: string | null | undefined): string {
  if (!raw) return '';
  let value = String(raw).trim();
  if (!value) return '';
  const zoneIndex = value.indexOf('%');
  if (zoneIndex !== -1) value = value.slice(0, zoneIndex);
  return stripIpv4Mapped(value);
}

function parseIpv4ToBigInt(ip: string): bigint | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0n;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    value = (value << 8n) + BigInt(octet);
  }
  return value;
}

function parseIpv6ToBigInt(ip: string): bigint | null {
  let working = ip.toLowerCase();
  if (working.includes('.')) {
    const lastColon = working.lastIndexOf(':');
    if (lastColon === -1) return null;
    const v4 = working.slice(lastColon + 1);
    const parts = v4.split('.').map(Number);
    if (
      parts.length !== 4 ||
      parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)
    ) {
      return null;
    }
    const high = ((parts[0] << 8) | parts[1]).toString(16);
    const low = ((parts[2] << 8) | parts[3]).toString(16);
    working = `${working.slice(0, lastColon)}:${high}:${low}`;
  }

  const halves = working.split('::');
  if (halves.length > 2) return null;
  let groups: string[];
  if (halves.length === 2) {
    const left = halves[0] ? halves[0].split(':') : [];
    const right = halves[1] ? halves[1].split(':') : [];
    const missing = 8 - left.length - right.length;
    if (missing < 0) return null;
    groups = [...left, ...Array.from({ length: missing }, () => '0'), ...right];
  } else {
    groups = working.split(':');
  }
  if (groups.length !== 8) return null;

  let value = 0n;
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    value = (value << 16n) + BigInt(parseInt(group, 16));
  }
  return value;
}

function parseIpToBigInt(ip: string, family: 4 | 6): bigint | null {
  return family === 4 ? parseIpv4ToBigInt(ip) : parseIpv6ToBigInt(ip);
}

export function parseNetworkEntry(entry: string): ParsedNetwork | null {
  const value = normalizeClientIp(entry);
  if (!value) return null;
  const pieces = value.split('/');
  if (pieces.length > 2) return null;
  const [address, prefixRaw] = pieces;
  const family = isIP(address);
  if (family !== 4 && family !== 6) return null;

  const bits = family === 4 ? 32 : 128;
  let prefix = bits;
  if (prefixRaw !== undefined) {
    if (!/^\d{1,3}$/.test(prefixRaw)) return null;
    prefix = Number(prefixRaw);
    if (prefix < 0 || prefix > bits) return null;
  }

  const ipValue = parseIpToBigInt(address, family);
  if (ipValue === null) return null;
  const mask =
    prefix === 0 ? 0n : ((1n << BigInt(prefix)) - 1n) << BigInt(bits - prefix);
  return { family, network: ipValue & mask, prefix };
}

export function isValidTrustProxyNetwork(entry: string): boolean {
  const parsed = parseNetworkEntry(entry);
  // Un /0 confiaría en cualquier origen y permitiría falsificar XFF.
  return Boolean(parsed && parsed.prefix > 0);
}

export function ipMatchesNetwork(ip: string, network: ParsedNetwork): boolean {
  const value = normalizeClientIp(ip);
  if (isIP(value) !== network.family) return false;
  const ipValue = parseIpToBigInt(value, network.family);
  if (ipValue === null) return false;
  const bits = network.family === 4 ? 32 : 128;
  const mask =
    network.prefix === 0
      ? 0n
      : ((1n << BigInt(network.prefix)) - 1n) << BigInt(bits - network.prefix);
  return (ipValue & mask) === network.network;
}

export function matchesIpAllowlist(
  ip: string,
  rawAllowlist: string | undefined,
): boolean {
  if (!rawAllowlist) return false;
  return rawAllowlist
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .some((entry) => {
      const network = parseNetworkEntry(entry);
      return Boolean(
        network && network.prefix > 0 && ipMatchesNetwork(ip, network),
      );
    });
}
