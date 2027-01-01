import { apiRequest } from './client';

export type DeviceInput = {
  name: string;
  profile_id: number;
};

export type DeviceBinding = { device_id: number | null; data_key: string | null };

export type Device = DeviceInput & {
  id: number;
  token: string;
  status: 'online' | 'offline';
  last_seen: string | null;
};

export async function listDevices(signal: AbortSignal): Promise<Device[]> {
  const response = await apiRequest('/devices', { signal });
  const devices: unknown = await response.json();
  if (!Array.isArray(devices)) throw new Error('Liste d’équipements invalide');
  return devices;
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
