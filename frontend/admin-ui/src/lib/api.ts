export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/$/, '');
export const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || API_URL;
export const STORE_URL = process.env.NEXT_PUBLIC_STORE_URL || 'http://localhost:3000';

const ACCESS_TOKEN_KEY = 'tv_admin_access';
const REFRESH_TOKEN_KEY = 'tv_admin_refresh';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface Paginated<T> {
  items: T[];
  meta: PaginationMeta;
}

export class ApiError extends Error {
  status: number;
  code: string;
  fieldErrors: Record<string, string>;

  constructor(
    status: number,
    message: string,
    code = 'ERROR',
    errors?: Array<{ field: string; message: string }>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = {};
    errors?.forEach((item) => {
      if (!this.fieldErrors[item.field]) this.fieldErrors[item.field] = item.message;
    });
  }
}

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

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  anonymous?: boolean;
  query?: Record<string, string | number | boolean | undefined | null>;
}

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMeta;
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

async function request<T>(
  path: string,
  options: RequestOptions = {},
  isRetry = false,
): Promise<ApiEnvelope<T>> {
  const { body, anonymous, query, headers, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const finalHeaders: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...((headers as Record<string, string>) || {}),
  };

  if (!anonymous) {
    const token = tokenStore.access;
    if (token) finalHeaders.Authorization = `Bearer ${token}`;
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
      `Cannot reach the API at ${API_URL}. Is the backend running?`,
      'NETWORK_ERROR',
    );
  }

  if (response.status === 401 && !isRetry && !anonymous && tokenStore.refresh) {
    if (await refreshSession()) return request<T>(path, options, true);
  }

  const text = await response.text();
  let payload: ApiEnvelope<T>;
  try {
    payload = text
      ? (JSON.parse(text) as ApiEnvelope<T>)
      : ({ success: response.ok, message: '', data: null as T });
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

export async function apiGet<T>(path: string, options?: RequestOptions): Promise<T> {
  return (await request<T>(path, { ...options, method: 'GET' })).data;
}

export async function apiPost<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return (await request<T>(path, { ...options, method: 'POST', body })).data;
}

export async function apiPut<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return (await request<T>(path, { ...options, method: 'PUT', body })).data;
}

export async function apiPatch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return (await request<T>(path, { ...options, method: 'PATCH', body })).data;
}

export async function apiDelete<T>(path: string, options?: RequestOptions): Promise<T> {
  return (await request<T>(path, { ...options, method: 'DELETE' })).data;
}

export async function apiList<T>(path: string, options?: RequestOptions): Promise<Paginated<T>> {
  const payload = await request<T[]>(path, { ...options, method: 'GET' });
  const fallback: PaginationMeta = {
    page: 1,
    limit: payload.data?.length ?? 0,
    total: payload.data?.length ?? 0,
    totalPages: 1,
    hasNext: false,
    hasPrev: false,
  };
  return { items: payload.data ?? [], meta: payload.meta ?? fallback };
}

/** Streams a protected file (invoice PDF, CSV export) straight to a download. */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const response = await fetch(buildUrl(path), {
    headers: { Authorization: `Bearer ${tokenStore.access ?? ''}` },
  });
  if (!response.ok) {
    let message = 'Download failed';
    try {
      message = (await response.json()).message ?? message;
    } catch {
      /* keep the generic message */
    }
    throw new ApiError(response.status, message);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Opens a protected PDF in a new tab so the browser's print dialog can be used. */
export async function openFileInTab(path: string): Promise<void> {
  const response = await fetch(buildUrl(path), {
    headers: { Authorization: `Bearer ${tokenStore.access ?? ''}` },
  });
  if (!response.ok) throw new ApiError(response.status, 'Could not open that file');
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const tab = window.open(url, '_blank');
  // Give the tab time to load before releasing the object URL.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  if (!tab) throw new ApiError(0, 'Your browser blocked the pop-up. Allow pop-ups and try again.');
}

export function errorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}
