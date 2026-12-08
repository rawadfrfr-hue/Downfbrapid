import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

declare global {
  var __savevibeDownloadSigningKey: string | undefined;
}

function getDownloadSigningSecret(): string {
  const configured =
    process.env.DOWNLOAD_TOKEN_SECRET?.trim() ||
    process.env.YTDLP_API_SECRET?.trim() ||
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (configured && configured.length >= 16) {
    return configured;
  }

  if (!globalThis.__savevibeDownloadSigningKey) {
    globalThis.__savevibeDownloadSigningKey = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__savevibeDownloadSigningKey;
}

export function signDownloadUrl(
  targetUrl: string,
  ttlSeconds: number = 7200
): { exp: string; sig: string } {
  const exp = String(Math.floor(Date.now() / 1000) + ttlSeconds);
  const payload = `${exp}\n${targetUrl}`;
  const sig = crypto
    .createHmac('sha256', getDownloadSigningSecret())
    .update(payload)
    .digest('base64url');
  return { exp, sig };
}

export function verifyDownloadUrlSignature(
  targetUrl: string,
  exp: string | null,
  sig: string | null
): boolean {
  if (!targetUrl || !exp || !sig) return false;
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || expNum < Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expectedSig = crypto
    .createHmac('sha256', getDownloadSigningSecret())
    .update(`${exp}\n${targetUrl}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

export function buildSignedDownloadProxyUrl(
  mediaUrl: string,
  filename: string,
  inline: boolean = false
): string {
  const { exp, sig } = signDownloadUrl(mediaUrl);
  const params = new URLSearchParams({
    url: mediaUrl,
    filename,
    dl: inline ? '0' : '1',
    exp,
    sig,
  });
  return `/api/download?${params.toString()}`;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (ip.startsWith('::ffff:')) {
    const tail = ip.slice(7);
    if (net.isIPv4(tail)) {
      return isPrivateOrReservedIp(tail);
    }
    const hexParts = tail.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateOrReservedIp(ipv4);
      }
    }
    return true;
  }

  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // CGNAT 100.64.0.0/10
      (a === 169 && b === 254) || // Link-local / Cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0 && parts[2] === 0) ||
      (a === 192 && b === 0 && parts[2] === 2) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224 // Multicast & reserved
    ) {
      return true;
    }
    return false;
  }

  if (net.isIPv6(ip)) {
    if (
      ip === '::' ||
      ip === '::1' ||
      ip.startsWith('fe80:') ||
      ip.startsWith('fe9') ||
      ip.startsWith('fea') ||
      ip.startsWith('feb') ||
      ip.startsWith('fc') ||
      ip.startsWith('fd') ||
      ip.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }

  return true;
}

export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!host) return true;

  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    return true;
  }

  // Reject decimal/hex/octal obfuscated IPv4 literals (e.g. 2130706433 or 0x7f000001)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }

  if (net.isIP(host)) {
    return isPrivateOrReservedIp(host);
  }

  return false;
}

export async function assertSafeRemoteMediaUrl(
  rawUrl: string,
  allowedHttpBackend?: string
): Promise<URL> {
  const parsedUrl = new URL(rawUrl);
  const normalizedTarget = parsedUrl.toString();

  const isAllowedHttpBackend =
    parsedUrl.protocol === 'http:' &&
    Boolean(allowedHttpBackend) &&
    normalizedTarget.startsWith(`${allowedHttpBackend}/`);

  if (parsedUrl.protocol !== 'https:' && !isAllowedHttpBackend) {
    throw new Error('Unsupported URL protocol.');
  }

  if (parsedUrl.username || parsedUrl.password) {
    throw new Error('Credentials in media URL are not allowed.');
  }

  if (isBlockedHostname(parsedUrl.hostname)) {
    throw new Error('Access to host is blocked.');
  }

  // Verify DNS resolution does not point to loopback/private/link-local metadata IPs
  const cleanHost = parsedUrl.hostname.replace(/^\[|\]$/g, '');
  if (!net.isIP(cleanHost)) {
    try {
      const records = await dns.lookup(cleanHost, { all: true });
      if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
        throw new Error('Resolved destination IP is blocked.');
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('blocked')) {
        throw err;
      }
      throw new Error('Unable to resolve media host safely.');
    }
  }

  return parsedUrl;
}
