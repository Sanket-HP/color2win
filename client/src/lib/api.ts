const TOKEN_STORAGE_KEY = 'color2win_jwt_token';

const FALLBACK_BACKEND_URL = import.meta.env.DEV
  ? 'http://localhost:4000'
  : 'https://color2win-api.onrender.com';

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || FALLBACK_BACKEND_URL
).replace(/\/+$/, '');

export const SOCKET_BASE_URL = (
  import.meta.env.VITE_SOCKET_URL ||
  import.meta.env.VITE_API_URL ||
  FALLBACK_BACKEND_URL
).replace(/\/+$/, '');

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      0,
      'Unable to reach server. Please check your internet connection and try again.',
      'NETWORK_ERROR',
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error ?? `Request failed (${response.status})`,
      data?.code,
    );
  }

  return data as T;
}
