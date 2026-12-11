import type { ApiErrorBody } from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface ApiClientConfig {
  getToken?: () => string | null;
  onUnauthorized?: () => void;
}

let clientConfig: ApiClientConfig = {};

export function configureApiClient(config: ApiClientConfig): void {
  clientConfig = { ...config };
}

export function resetApiClientConfig(): void {
  clientConfig = {};
}

function resolveBaseUrl(): string {
  const raw = import.meta.env.VITE_API_URL ?? '';
  return raw.trim().replace(/\/+$/, '');
}

export interface ApiRequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  token?: string | null;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');

  const token =
    options.token !== undefined ? options.token : clientConfig.getToken?.() ?? null;
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let body: string | undefined;
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${resolveBaseUrl()}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body,
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the server. Please check your connection and try again.',
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  if (!response.ok) {
    let code = 'REQUEST_FAILED';
    let message = `Request failed with status ${response.status}`;

    try {
      const parsed = (await response.json()) as ApiErrorBody;
      if (parsed?.error?.code) {
        code = parsed.error.code;
      }
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
    } catch {
      // Non-JSON error bodies fall back to status-based defaults.
    }

    if (response.status === 401) {
      clientConfig.onUnauthorized?.();
    }

    throw new ApiError(response.status, code, message);
  }

  return (await response.json()) as T;
}
