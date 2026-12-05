import type { ApiErrorDetail, ApiResponse, PaginationMeta } from '@shared/types/api';

const devApiBase =
  import.meta.env.VITE_API_URL?.trim() ||
  import.meta.env.VITE_API_BASE_URL?.trim() ||
  'http://localhost:5000/api/v1';

export const API_BASE_URL = import.meta.env.PROD ? '/api/v1' : devApiBase.replace(/\/$/, '');

const TOKEN_STORAGE_KEY = 'studysphere_access_token';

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

export async function apiRequestWithMeta<T>(
  path: string,
  options: RequestInit = {},
): Promise<ApiResultWithMeta<T>> {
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
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiClientError(0, 'Unable to reach StudySphere server. Check your connection.', 'NETWORK_ERROR');
  }

  let payload: ApiResponse<T> | null;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload || !payload.success) {
    if (response.status === 401 && token && onUnauthorizedCallback) {
      onUnauthorizedCallback();
    }

    const errorInfo = payload && !payload.success ? payload.error : null;
    throw new ApiClientError(
      response.status,
      errorInfo?.message || `Request failed with status ${response.status}`,
      errorInfo?.code || 'REQUEST_FAILED',
      errorInfo?.details,
    );
  }

  return {
    data: payload.data,
    meta: payload.meta,
    message: payload.message,
  };
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const result = await apiRequestWithMeta<T>(path, options);
  return result.data;
}
