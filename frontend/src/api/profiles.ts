import { apiRequest } from './client';

export type ProfileInput = {
  name: string;
  device_type: 'sensor' | 'actuator';
  protocol: 'mqtt' | 'http';
  data_keys: string[];
  mapping: Record<string, unknown>;
};

export type Profile = ProfileInput & { id: number };

export async function listProfiles(signal: AbortSignal): Promise<Profile[]> {
  const response = await apiRequest('/profiles', { signal });
  const profiles: unknown = await response.json();
  if (!Array.isArray(profiles)) throw new Error('Liste de profils invalide');
  return profiles;
}

export async function saveProfile(input: ProfileInput, id?: number): Promise<Profile> {
  const isNew = id === undefined;
  const response = await apiRequest(isNew ? '/profiles' : `/profiles/${id}`, {
    method: isNew ? 'POST' : 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return response.json();
}

export async function deleteProfile(id: number): Promise<void> {
  await apiRequest(`/profiles/${id}`, { method: 'DELETE' });
}
