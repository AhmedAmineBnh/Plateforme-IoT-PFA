import { getAccessToken, setAccessToken } from './token';

const baseUrl: string | undefined = import.meta.env.VITE_API_BASE_URL;

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly response?: Response) {
    super(`API request failed (${status})`);
    this.name = 'ApiError';
  }
}

export function getApiUrl(path: `/${string}`): string {
  if (!baseUrl) {
    throw new Error('Set VITE_API_BASE_URL in frontend/.env.local');
  }

  return `${baseUrl.replace(/\/+$/, '')}${path}`;
}

export async function apiRequest(path: `/${string}`, options: RequestInit = {}) {
  const url = getApiUrl(path);
  const token = getAccessToken();
  const headers = new Headers(options.headers);

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (response.status === 401 && token && getAccessToken() === token) {
    setAccessToken(null);
  }

  if (!response.ok) {
    throw new ApiError(response.status, response);
  }

  return response;
}
