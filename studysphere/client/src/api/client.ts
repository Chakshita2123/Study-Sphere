import type { ApiErrorDetail, PaginationMeta } from '@shared/types/api';

export const HTML_RESPONSE_ERROR_MESSAGE =
  'The API returned a web page instead of data. Check the API URL configuration.';

const MISSING_CONFIG_MESSAGE =
  'Missing API base URL. Set VITE_API_URL (for example, http://localhost:5000/api/v1 in development or https://your-backend.onrender.com/api/v1 in production).';

export interface ResolvedApiBaseConfig {
  baseUrl: string;
  error: string | null;
}

/**
 * Normalizes and validates the configured API base URL (trim spaces, strip
 * trailing slashes, and require https:// in production or http:///https:// in dev).
 */
export function normalizeApiBaseUrl(
  rawValue: string | undefined,
  requireHttps = import.meta.env.PROD,
): ResolvedApiBaseConfig {
  if (typeof rawValue !== 'string' || rawValue.trim() === '') {
    return { baseUrl: '', error: MISSING_CONFIG_MESSAGE };
  }

  const trimmed = rawValue.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { baseUrl: '', error: MISSING_CONFIG_MESSAGE };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      baseUrl: '',
      error: `Invalid API base URL "${trimmed}". VITE_API_URL must be an absolute ${requireHttps ? 'https://' : 'http:// or https://'} URL (for example, https://study-sphere-ztyg.onrender.com/api/v1).`,
    };
  }

  if (requireHttps) {
    if (parsed.protocol !== 'https:') {
      return {
        baseUrl: '',
        error: `Invalid API base URL protocol "${parsed.protocol}". Production builds require an https:// URL (for example, https://study-sphere-ztyg.onrender.com/api/v1).`,
      };
    }
  } else if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      baseUrl: '',
      error: `Invalid API base URL protocol "${parsed.protocol}". VITE_API_URL must start with http:// or https://.`,
    };
  }

  if (!parsed.hostname) {
    return {
      baseUrl: '',
      error: `Invalid API base URL "${trimmed}". Hostname is required.`,
    };
  }

  return { baseUrl: trimmed, error: null };
}

const rawApiBaseUrl = import.meta.env.VITE_API_URL?.trim()
  ? import.meta.env.VITE_API_URL
  : import.meta.env.VITE_API_BASE_URL;

const resolvedApiConfig = normalizeApiBaseUrl(rawApiBaseUrl);

export const API_BASE_URL = resolvedApiConfig.baseUrl;
export const API_CONFIG_ERROR = resolvedApiConfig.error;

if (import.meta.env.PROD && API_CONFIG_ERROR) {
  console.error(`[StudySphere API] ${API_CONFIG_ERROR}`);
  throw new Error(`[StudySphere API] ${API_CONFIG_ERROR}`);
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];

  constructor(
    status: number,
    message: string,
    code = 'API_ERROR',
    details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function requireApiBaseUrl(): string {
  if (!API_BASE_URL) {
    throw new ApiClientError(
      0,
      API_CONFIG_ERROR || 'API URL is not configured. Check the application configuration.',
      'API_CONFIG_ERROR',
    );
  }
  return API_BASE_URL;
}

export function isHtmlResponse(contentType: string | null, bodyText = ''): boolean {
  const normalizedType = (contentType || '').toLowerCase();
  if (normalizedType.includes('text/html') || normalizedType.includes('application/xhtml+xml')) {
    return true;
  }

  const trimmedBody = bodyText.trimStart().toLowerCase();
  return (
    trimmedBody.startsWith('<!doctype html') ||
    trimmedBody.startsWith('<html') ||
    trimmedBody.startsWith('<!doctype')
  );
}

const TOKEN_STORAGE_KEY = 'studysphere_access_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearStoredToken(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

type UnauthorizedHandler = () => void;
let onUnauthorizedCallback: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorizedCallback = handler;
}

export interface ApiResultWithMeta<T> {
  data: T;
  meta?: PaginationMeta;
  message?: string;
}

interface RawServerError {
  message?: string;
  code?: string;
  details?: ApiErrorDetail[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractServerError(payload: unknown): RawServerError {
  if (!isRecord(payload)) {
    return {};
  }

  const topMessage =
    typeof payload.message === 'string' && payload.message.trim()
      ? payload.message.trim()
      : undefined;
  const topCode =
    typeof payload.code === 'string' && payload.code.trim() ? payload.code.trim() : undefined;

  const rawError = payload.error;
  if (isRecord(rawError)) {
    const errMessage =
      typeof rawError.message === 'string' && rawError.message.trim()
        ? rawError.message.trim()
        : undefined;
    const errCode =
      typeof rawError.code === 'string' && rawError.code.trim()
        ? rawError.code.trim()
        : undefined;
    const details = Array.isArray(rawError.details)
      ? (rawError.details as ApiErrorDetail[])
      : undefined;

    return {
      message: errMessage ?? topMessage,
      code: errCode ?? topCode,
      details,
    };
  }

  if (typeof rawError === 'string' && rawError.trim()) {
    return { message: rawError.trim(), code: topCode };
  }

  return { message: topMessage, code: topCode };
}

export async function apiRequestWithMeta<T>(
  path: string,
  options: RequestInit = {},
): Promise<ApiResultWithMeta<T>> {
  const baseUrl = requireApiBaseUrl();
  const token = getStoredToken();
  const headers = new Headers(options.headers);

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiClientError(0, 'Unable to reach StudySphere server. Check your connection.', 'NETWORK_ERROR');
  }

  let rawText: string;
  try {
    rawText = await response.text();
  } catch {
    rawText = '';
  }

  if (isHtmlResponse(response.headers.get('content-type'), rawText)) {
    throw new ApiClientError(
      response.status,
      HTML_RESPONSE_ERROR_MESSAGE,
      'INVALID_HTML_RESPONSE',
    );
  }

  const notifyUnauthorizedIfNeeded = () => {
    if (response.status === 401 && token && onUnauthorizedCallback) {
      onUnauthorizedCallback();
    }
  };

  if (!rawText.trim()) {
    notifyUnauthorizedIfNeeded();
    throw new ApiClientError(
      response.status,
      response.ok
        ? 'The API returned an empty response instead of JSON.'
        : `Request failed with status ${response.status}`,
      response.ok ? 'EMPTY_RESPONSE' : 'REQUEST_FAILED',
    );
  }

  let parsedPayload: unknown;
  try {
    parsedPayload = JSON.parse(rawText) as unknown;
  } catch {
    notifyUnauthorizedIfNeeded();
    throw new ApiClientError(
      response.status,
      response.ok
        ? 'The API returned a non-JSON response.'
        : `Request failed with status ${response.status}`,
      response.ok ? 'INVALID_JSON_RESPONSE' : 'REQUEST_FAILED',
    );
  }

  if (isRecord(parsedPayload) && typeof parsedPayload.success === 'boolean') {
    if (parsedPayload.success === false || !response.ok) {
      notifyUnauthorizedIfNeeded();
      const errorInfo = extractServerError(parsedPayload);
      throw new ApiClientError(
        response.status,
        errorInfo.message || `Request failed with status ${response.status}`,
        errorInfo.code || 'REQUEST_FAILED',
        errorInfo.details,
      );
    }

    if (parsedPayload.success === true) {
      const meta = parsedPayload.meta as PaginationMeta | undefined;
      const message =
        typeof parsedPayload.message === 'string' ? parsedPayload.message : undefined;

      if ('data' in parsedPayload && parsedPayload.data !== undefined) {
        return {
          data: parsedPayload.data as T,
          meta,
          message,
        };
      }

      const unwrappedEntries = Object.entries(parsedPayload).filter(
        ([key]) => key !== 'success' && key !== 'message' && key !== 'meta',
      );
      if (unwrappedEntries.length > 0) {
        return {
          data: Object.fromEntries(unwrappedEntries) as T,
          meta,
          message,
        };
      }

      throw new ApiClientError(
        response.status,
        'The API returned an empty data payload.',
        'INVALID_API_RESPONSE',
      );
    }
  }

  if (!response.ok || (isRecord(parsedPayload) && 'error' in parsedPayload && parsedPayload.error)) {
    notifyUnauthorizedIfNeeded();
    const errorInfo = extractServerError(parsedPayload);
    throw new ApiClientError(
      response.status,
      errorInfo.message || `Request failed with status ${response.status}`,
      errorInfo.code || 'REQUEST_FAILED',
      errorInfo.details,
    );
  }

  return {
    data: parsedPayload as T,
  };
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const result = await apiRequestWithMeta<T>(path, options);
  return result.data;
}
