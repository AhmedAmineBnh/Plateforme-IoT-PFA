import { apiRequest } from './client';
import type { RuleOperator } from './rules';

export type Alarm = {
  id: number;
  device_id: number;
  device_name: string;
  data_key: string;
  operator: RuleOperator;
  threshold: number;
  value: number;
  created_at: string;
  resolved_at: string | null;
};

async function readAlarms(path: `/${string}`, signal: AbortSignal): Promise<Alarm[]> {
  const response = await apiRequest(path, { signal, cache: 'no-store' });
  const alarms: unknown = await response.json();
  if (!Array.isArray(alarms)) throw new Error('Liste d’alarmes invalide');
  return alarms;
}

export function listAlarms(signal: AbortSignal): Promise<Alarm[]> {
  return readAlarms('/alarms', signal);
}

export function listDeviceAlarms(deviceId: number, signal: AbortSignal): Promise<Alarm[]> {
  return readAlarms(`/devices/${deviceId}/alarms`, signal);
}
