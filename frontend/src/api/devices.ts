import { apiRequest } from './client';

export type DeviceInput = {
  name: string;
  /** null : profil générique, tout est détecté. */
  profile_id: number | null;
  topic: string | null;
  latitude: number | null;
  longitude: number | null;
};

export type DeviceBinding = { device_id: number | null; data_key: string | null };

export type Device = DeviceInput & {
  id: number;
  profile_id: number;
  identifier: string | null;
  token: string;
  status: 'online' | 'offline';
  last_seen: string | null;
  last_measure_at: string | null;
};

export async function listDevices(signal: AbortSignal): Promise<Device[]> {
  const response = await apiRequest('/devices', { signal });
  const devices: unknown = await response.json();
  if (!Array.isArray(devices)) throw new Error('Liste d’équipements invalide');
  return devices;
}

export async function readDevice(id: number, signal: AbortSignal): Promise<Device> {
  const response = await apiRequest(`/devices/${id}`, { signal, cache: 'no-store' });
  return response.json();
}

export type Position = { latitude: number; longitude: number; ts: string | null };
export type DevicePosition = { device_name: string; status: Device['status']; position: Position | null };

export async function readDevicePosition(id: number, signal: AbortSignal): Promise<DevicePosition> {
  const response = await apiRequest(`/devices/${id}/position`, { signal, cache: 'no-store' });
  return response.json();
}

export type DiscoveredTopic = { topic: string; message: string; measures: Record<string, number>; seen_at: string };

export async function listDiscoveredTopics(signal: AbortSignal): Promise<DiscoveredTopic[]> {
  const response = await apiRequest('/devices/discovered', { signal, cache: 'no-store' });
  const topics: unknown = await response.json();
  if (!Array.isArray(topics)) throw new Error('Liste de topics invalide');
  return topics;
}

export async function saveDevice(input: DeviceInput, id?: number): Promise<Device> {
  const isNew = id === undefined;
  const response = await apiRequest(isNew ? '/devices' : `/devices/${id}`, {
    method: isNew ? 'POST' : 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return response.json();
}

export type ImportResult = {
  created: number;
  duplicates: number;
  errors: number;
  lines: {
    line: number;
    name: string;
    identifier: string;
    status: 'created' | 'duplicate' | 'error';
    detail: string | null;
  }[];
};

export async function importDevices(profileId: number, file: File): Promise<ImportResult> {
  const response = await apiRequest(`/devices/import?profile_id=${profileId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/csv' },
    body: file,
  });
  return response.json();
}

export async function deleteDevice(id: number): Promise<void> {
  await apiRequest(`/devices/${id}`, { method: 'DELETE' });
}

export async function sendDeviceCommand(deviceId: number, key: string, value: boolean | number): Promise<void> {
  await apiRequest(`/devices/${deviceId}/commands`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, value }),
  });
}
