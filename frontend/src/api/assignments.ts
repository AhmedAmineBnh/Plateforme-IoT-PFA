import { apiRequest } from './client';

export type AssignableUser = { id: number; email: string };

function isAssignableUser(value: unknown): value is AssignableUser {
  if (typeof value !== 'object' || value === null) return false;
  const { id, email } = value as Partial<AssignableUser>;
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 && typeof email === 'string';
}

async function readUsers(response: Response): Promise<AssignableUser[]> {
  const users: unknown = await response.json();
  if (!Array.isArray(users) || !users.every(isAssignableUser)) {
    throw new Error('Liste d’utilisateurs invalide');
  }
  return users;
}

export async function listAssignableUsers(signal: AbortSignal): Promise<AssignableUser[]> {
  return readUsers(await apiRequest('/users', { signal, cache: 'no-store' }));
}

export async function listPageUsers(pageId: number, signal: AbortSignal): Promise<AssignableUser[]> {
  return readUsers(await apiRequest(`/pages/${pageId}/users`, { signal, cache: 'no-store' }));
}

export async function savePageUsers(pageId: number, userIds: number[], signal: AbortSignal): Promise<AssignableUser[]> {
  return readUsers(await apiRequest(`/pages/${pageId}/users`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_ids: userIds }),
    signal,
  }));
}
