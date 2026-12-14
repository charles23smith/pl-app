// Thin wrapper around fetch for our API. Every call goes through /api (the Vite proxy in dev),
// so the browser only talks to one origin and the session cookie is sent automatically.

// Error with the HTTP status, so screens can react to 401 / 404 differently from other failures.
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// Returns the parsed JSON body, or null for 204 No Content.
// Throws ApiError for 4xx/5xx (using the server's { error } message), or a TypeError if the network fails.
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T | null> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');

  const res = await fetch(`/api${path}`, { ...init, headers, credentials: 'same-origin' });
  if (res.status === 204) return null;

  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
        ? body.error
        : `Request failed (${res.status})`;
    throw new ApiError(res.status, message);
  }
  return body as T;
}
