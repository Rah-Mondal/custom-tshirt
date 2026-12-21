import { Paginated } from './types';

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/$/, '');

const ACCESS_TOKEN_KEY = 'tv_access_token';
const REFRESH_TOKEN_KEY = 'tv_refresh_token';
const CART_SESSION_KEY = 'tv_cart_session';

/** Thrown for any non-2xx API response; carries the server's own wording. */
export class ApiError extends Error {
  status: number;
  code: string;
  fieldErrors: Record<string, string>;

  constructor(status: number, message: string, code = 'ERROR', errors?: Array<{ field: string; message: string }>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = {};
    errors?.forEach((item) => {
      if (!this.fieldErrors[item.field]) this.fieldErrors[item.field] = item.message;
    });
  }
}

/* --------------------------- token / session --------------------------- */

export const tokenStore = {
  get access(): string | null {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  },
  get refresh(): string | null {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(REFRESH_TOKEN_KEY);
  },
  set(accessToken: string, refreshToken: string) {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  clear() {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

/**
 * Guests get a UUID kept in localStorage so their cart survives a refresh and
 * can be merged into the account the moment they sign in.
 */
export function getCartSession(): string {
  if (typeof window === 'undefined') return '';
  let id = window.localStorage.getItem(CART_SESSION_KEY);
  if (!id) {
    id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}-4000-8000-${Math.random()
            .toString(16)
            .slice(2, 14)}`;
    window.localStorage.setItem(CART_SESSION_KEY, id);
  }
  return id;
}

export function clearCartSession() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(CART_SESSION_KEY);
}

/* ------------------------------- fetching ------------------------------ */

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  /** Skip the Authorization header even when a token exists. */
  anonymous?: boolean;
  query?: Record<string, string | number | boolean | undefined | null>;
}

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: Paginated<unknown>['meta'];
  code?: string;
  errors?: Array<{ field: string; message: string }>;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = new URL(path.startsWith('http') ? path : `${API_URL}${path}`);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }
  return url.toString();
}

let refreshInFlight: Promise<boolean> | null = null;

/** Exchanges the refresh token for a new pair. Concurrent callers share one call. */
async function refreshSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = tokenStore.refresh;
    if (!refreshToken) return false;
    try {
      const response = await fetch(`${API_URL}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) {
        tokenStore.clear();
        return false;
      }
      const payload = (await response.json()) as ApiEnvelope<{
        accessToken: string;
        refreshToken: string;
      }>;
      tokenStore.set(payload.data.accessToken, payload.data.refreshToken);
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function request<T>(path: string, options: RequestOptions = {}, isRetry = false): Promise<ApiEnvelope<T>> {
  const { body, anonymous, query, headers, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const finalHeaders: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...((headers as Record<string, string>) || {}),
  };

  if (!anonymous) {
    const token = tokenStore.access;
    if (token) finalHeaders.Authorization = `Bearer ${token}`;
    // Guest cart identity — harmless to send alongside a token.
    if (typeof window !== 'undefined') finalHeaders['x-cart-session'] = getCartSession();
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      ...rest,
      headers: finalHeaders,
      body: isFormData ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      'Cannot reach the server. Make sure the backend is running on ' + API_URL,
      'NETWORK_ERROR',
    );
  }

  // A 401 on a token we hold means it expired — refresh once and replay.
  if (response.status === 401 && !isRetry && !anonymous && tokenStore.refresh) {
    const refreshed = await refreshSession();
    if (refreshed) return request<T>(path, options, true);
  }

  const text = await response.text();
  let payload: ApiEnvelope<T>;
  try {
    payload = text ? (JSON.parse(text) as ApiEnvelope<T>) : ({ success: response.ok, message: '', data: null as T });
  } catch {
    throw new ApiError(response.status, 'The server returned an unexpected response', 'BAD_RESPONSE');
  }

  if (!response.ok || payload.success === false) {
    throw new ApiError(
      response.status,
      payload.message || `Request failed (${response.status})`,
      payload.code,
      payload.errors,
    );
  }

  return payload;
}

/** Returns just the `data` field. */
export async function apiGet<T>(path: string, options?: RequestOptions): Promise<T> {
  return (await request<T>(path, { ...options, method: 'GET' })).data;
}

export async function apiPost<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return (await request<T>(path, { ...options, method: 'POST', body })).data;
}

export async function apiPatch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return (await request<T>(path, { ...options, method: 'PATCH', body })).data;
}

export async function apiPut<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return (await request<T>(path, { ...options, method: 'PUT', body })).data;
}

export async function apiDelete<T>(path: string, options?: RequestOptions): Promise<T> {
  return (await request<T>(path, { ...options, method: 'DELETE' })).data;
}

/** For list endpoints — returns both the rows and the pagination meta. */
export async function apiList<T>(path: string, options?: RequestOptions): Promise<Paginated<T>> {
  const payload = await request<T[]>(path, { ...options, method: 'GET' });
  return {
    items: payload.data ?? [],
    meta:
      payload.meta ??
      ({ page: 1, limit: payload.data?.length ?? 0, total: payload.data?.length ?? 0, totalPages: 1, hasNext: false, hasPrev: false } as Paginated<T>['meta']),
  };
}

/** Full message from an unknown error, for toasts. */
export function errorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}
