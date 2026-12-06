import type { CorsOptions } from 'cors';

const ALLOWED_METHODS = ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'];
const ALLOWED_HEADERS = ['Authorization', 'Content-Type'];

/**
 * Normalizes a single origin URL by trimming whitespace, removing trailing
 * slashes, requiring http/https, and lowercasing scheme + host + port.
 */
export function normalizeOrigin(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  if (!parsed.hostname) {
    return null;
  }

  return parsed.origin.toLowerCase();
}

/**
 * Parses a comma-separated CLIENT_URL string into a deduplicated list of
 * normalized lowercase origins.
 */
export function parseAllowedOrigins(rawClientUrl: string): string[] {
  const entries = rawClientUrl
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  if (entries.length === 0) {
    throw new Error('CLIENT_URL must contain at least one valid origin URL.');
  }

  const normalized: string[] = [];
  const seen = new Set<string>();

  for (const entry of entries) {
    const origin = normalizeOrigin(entry);
    if (!origin) {
      throw new Error(
        `Invalid origin "${entry}" in CLIENT_URL. Each comma-separated origin must be a valid http:// or https:// URL.`,
      );
    }
    if (!seen.has(origin)) {
      seen.add(origin);
      normalized.push(origin);
    }
  }

  return normalized;
}

/**
 * Resolves allowed CORS origins from CLIENT_URL, failing loudly at startup if
 * CLIENT_URL is missing in production.
 */
export function resolveClientOrigins(rawClientUrl: string | undefined, nodeEnv: string): string[] {
  const trimmed = rawClientUrl?.trim() ?? '';
  if (!trimmed) {
    if (nodeEnv === 'production') {
      throw new Error(
        'CLIENT_URL is required in production (set one or more comma-separated frontend origins, e.g. https://study-sphere-1-b02b.onrender.com).',
      );
    }
    return ['http://localhost:5173'];
  }

  return parseAllowedOrigins(trimmed);
}

/**
 * Checks whether an incoming request Origin matches the allowed origins
 * (case-insensitively and ignoring trailing slashes). Requests without an
 * Origin header (e.g., server-to-server, curl, health checks) are allowed.
 */
export function isOriginAllowed(
  requestOrigin: string | undefined,
  allowedOrigins: readonly string[],
): boolean {
  if (!requestOrigin) {
    return true;
  }

  const normalizedRequest = normalizeOrigin(requestOrigin);
  if (!normalizedRequest) {
    return false;
  }

  return allowedOrigins.some(
    (allowed) => normalizeOrigin(allowed) === normalizedRequest,
  );
}

export function createCorsOptions(
  allowedOrigins: readonly string[],
  warn: (message: string) => void = (msg) => console.warn(msg),
): CorsOptions {
  return {
    origin(requestOrigin, callback) {
      if (isOriginAllowed(requestOrigin, allowedOrigins)) {
        callback(null, true);
        return;
      }

      warn(
        `[CORS] Blocked request from origin "${requestOrigin}". Allowed origins: ${
          allowedOrigins.length > 0 ? allowedOrigins.join(', ') : '(none)'
        }`,
      );
      callback(null, false);
    },
    credentials: true,
    methods: ALLOWED_METHODS,
    allowedHeaders: ALLOWED_HEADERS,
    optionsSuccessStatus: 204,
  };
}
