import { apiRequest } from './client';

export type DataFormat = 'json' | 'xml' | 'csv' | 'auto';

export type MappingRule = {
  path: string;
  type?: 'number' | 'boolean';
  unit?: string;
  min?: number | null;
  max?: number | null;
};

export type Mapping = Record<string, MappingRule>;

export type SensorModel = { id: string; name: string; description: string; mapping: Mapping };

export type ProfileInput = {
  name: string;
  device_type: 'sensor' | 'actuator';
  protocol: 'mqtt' | 'http';
  data_format: DataFormat;
  /** Secondes entre deux envois attendus. */
  expected_interval: number;
  data_keys: string[];
  mapping: Mapping;
};

export type Profile = ProfileInput & { id: number };

export async function listProfiles(signal: AbortSignal): Promise<Profile[]> {
  const response = await apiRequest('/profiles', { signal });
  const profiles: unknown = await response.json();
  if (!Array.isArray(profiles)) throw new Error('Liste de profils invalide');
  return profiles;
}

export async function listSensorModels(signal: AbortSignal): Promise<SensorModel[]> {
  const response = await apiRequest('/sensor-models', { signal });
  const models: unknown = await response.json();
  if (!Array.isArray(models)) throw new Error('Liste de modèles invalide');
  return models;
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

export type MessageTestResult = {
  error: string | null;
  measures: { key: string; value: number; unit: string; type: 'number' | 'boolean' }[];
  rejected: { key: string; reason: string }[];
  missing: string[];
};

export async function testMessage(format: DataFormat, mapping: Mapping, message: string): Promise<MessageTestResult> {
  const response = await apiRequest('/profiles/test-message', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data_format: format, mapping, message }),
  });
  return response.json();
}

export async function deleteProfile(id: number): Promise<void> {
  await apiRequest(`/profiles/${id}`, { method: 'DELETE' });
}
