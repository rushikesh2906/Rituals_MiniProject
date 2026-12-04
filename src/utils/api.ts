interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
}

interface ApiRequestOptions {
  method?: string;
  body?: unknown;
  authenticated?: boolean;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  jwtExpiresAtMs: number;
}

const ACCESS_TOKEN_KEY = 'rituals.accessToken';
const REFRESH_TOKEN_KEY = 'rituals.refreshToken';

let refreshInProgress: Promise<string | null> | null = null;

function getApiBaseUrl(): string {
  const baseUrl = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('Backend API is not configured. Set VITE_API_BASE_URL to your backend URL ending in /api/v1.');
  }
  return baseUrl;
}

export function resolveApiAssetUrl(assetUrl: string): string {
  if (/^https?:\/\//i.test(assetUrl) || !assetUrl.startsWith('/api/v1/')) return assetUrl;
  return `${getApiBaseUrl().replace(/\/api\/v1\/?$/, '')}${assetUrl}`;
}

export function getAccessToken(): string | null {
  return sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return sessionStorage.getItem(REFRESH_TOKEN_KEY);
}

export function saveAuthTokens(tokens: AuthTokens): void {
  sessionStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
  sessionStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
}

export function clearAuthTokens(): void {
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  sessionStorage.removeItem(REFRESH_TOKEN_KEY);
}

async function readEnvelope<T>(response: Response): Promise<ApiEnvelope<T>> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Backend returned an invalid response (${response.status}).`);
  }

  if (!payload || typeof payload !== 'object') {
    throw new Error(`Backend returned an invalid response (${response.status}).`);
  }

  const envelope = payload as Partial<ApiEnvelope<T>>;
  if (!response.ok || envelope.success !== true) {
    throw new Error(envelope.message || `Backend request failed (${response.status}).`);
  }
  if (!('data' in envelope)) {
    throw new Error('Backend response did not include data.');
  }
  return envelope as ApiEnvelope<T>;
}

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  if (!refreshInProgress) {
    refreshInProgress = (async () => {
      try {
        const response = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        const { data } = await readEnvelope<AuthTokens>(response);
        saveAuthTokens(data);
        return data.accessToken;
      } catch (error) {
        clearAuthTokens();
        throw error;
      } finally {
        refreshInProgress = null;
      }
    })();
  }
  return refreshInProgress;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const authenticated = options.authenticated ?? false;
  const makeRequest = (token?: string | null) => {
    const headers = new Headers();
    if (options.body !== undefined) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(`${getApiBaseUrl()}${path}`, {
      method: options.method ?? 'GET',
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
  };

  let response = await makeRequest(authenticated ? getAccessToken() : null);
  if (response.status === 401 && authenticated) {
    const refreshedToken = await refreshAccessToken();
    if (!refreshedToken) {
      throw new Error('Your session expired. Please sign in again.');
    }
    response = await makeRequest(refreshedToken);
  }

  const { data } = await readEnvelope<T>(response);
  return data;
}
