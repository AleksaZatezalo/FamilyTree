import type { ApiErrorBody } from '@familytree/shared';

export type ApiErrorDetail = NonNullable<ApiErrorBody['error']['details']>[number];

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ApiErrorDetail[];

  constructor(status: number, code: string, message: string, details: ApiErrorDetail[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export type QueryValue =
  string | number | boolean | null | undefined | readonly (string | number)[];

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, QueryValue>;
  signal?: AbortSignal;
}

export function apiBase(): string {
  const configured = import.meta.env.REACT_APP_API_URL;
  return (configured || '/api').replace(/\/+$/, '');
}

export function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  const search = params.toString();
  return `${apiBase()}${path.startsWith('/') ? path : `/${path}`}${search ? `?${search}` : ''}`;
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const { error } = value;
  return (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  );
}

async function toApiError(response: Response): Promise<ApiError> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  if (isApiErrorBody(body)) {
    const { code, message, details } = body.error;
    return new ApiError(
      response.status,
      typeof code === 'string' ? code : 'HTTP_ERROR',
      message,
      Array.isArray(details) ? details : [],
    );
  }
  const message =
    response.status >= 500
      ? 'The server ran into a problem. Please try again in a moment.'
      : `The request failed (HTTP ${response.status}).`;
  return new ApiError(response.status, 'HTTP_ERROR', message);
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
  );
}

/** Performs the HTTP call and throws an {@link ApiError} for network failures and non-2xx answers. */
export async function rawRequest(path: string, options: RequestOptions = {}): Promise<Response> {
  const { method = 'GET', body, query, signal } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Could not reach the server. Check your connection and try again.',
    );
  }

  if (!response.ok) throw await toApiError(response);
  return response;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await rawRequest(path, options);
  if (response.status === 204 || response.status === 205) return undefined as T;

  const text = await response.text();
  if (text === '') return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(
      response.status,
      'INVALID_RESPONSE',
      'The server sent an unreadable answer.',
    );
  }
}

/** Maps `details[].path` (e.g. "foundingMember.firstName") to messages per top-level field name. */
export function fieldErrorsFromApiError(
  error: unknown,
  prefix = '',
): { fields: Record<string, string>; unmapped: string[] } {
  const fields: Record<string, string> = {};
  const unmapped: string[] = [];
  if (!(error instanceof ApiError)) return { fields, unmapped };
  for (const detail of error.details) {
    const path = detail.path.startsWith(prefix) ? detail.path.slice(prefix.length) : null;
    const key = path?.split('.')[0];
    if (key && !(key in fields)) fields[key] = detail.message;
    else if (!key) unmapped.push(detail.message);
  }
  return { fields, unmapped };
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}

/** The message of an error plus the individual problems the API reported for the request. */
export function describeError(error: unknown): { message: string; details: string[] } {
  const details = error instanceof ApiError ? error.details.map((detail) => detail.message) : [];
  return { message: errorMessage(error), details };
}
