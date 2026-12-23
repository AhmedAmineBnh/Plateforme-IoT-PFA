import { apiRequest } from './client';
import { getAccessToken, setAccessToken } from './token';

export type Session = {
  accessToken: string;
  role: 'admin' | 'user';
};

export async function signIn(email: string, password: string): Promise<Session> {
  const response = await apiRequest('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const payload: unknown = await response.json();

  if (!payload || typeof payload !== 'object' || !('access_token' in payload)
    || typeof payload.access_token !== 'string' || !payload.access_token) {
    throw new Error('Jeton de connexion manquant');
  }

  const accessToken = payload.access_token;
  setAccessToken(accessToken);

  try {
    const currentUser = await apiRequest('/auth/me');
    const identity: unknown = await currentUser.json();
    if (!identity || typeof identity !== 'object' || !('role' in identity)
      || (identity.role !== 'admin' && identity.role !== 'user')) {
      throw new Error('Rôle de connexion inconnu');
    }
    if (getAccessToken() !== accessToken) {
      throw new Error('Session expirée');
    }
    return { accessToken, role: identity.role };
  } catch (error) {
    if (getAccessToken() === accessToken) setAccessToken(null);
    throw error;
  }
}
