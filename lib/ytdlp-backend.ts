/**
 * Normalizes YTDLP_BACKEND_URL from environment variables.
 * Handles bare domains (e.g. "savevibe-api.go.altare.global"), trailing slashes,
 * and accidental whitespace/quotes.
 */
export function getYtdlpBackendUrl(): string | undefined {
  const raw = process.env.YTDLP_BACKEND_URL?.trim().replace(/^["']|["']$/g, '').trim();
  if (!raw) return undefined;

  const withoutTrailingSlash = raw.replace(/\/+$/, '');
  const hasProtocol = /^https?:\/\//i.test(withoutTrailingSlash);
  const isLocalHost = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(withoutTrailingSlash);
  const candidate = hasProtocol
    ? withoutTrailingSlash
    : `${isLocalHost ? 'http' : 'https'}://${withoutTrailingSlash}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return undefined;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return undefined;
  }
}
