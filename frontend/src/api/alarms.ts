import { apiRequest } from './client';

export type Alarm = {
  id: number;
  device_id: number;
  device_name: string;
  data_key: string;
  operator: '>' | '<' | '=';
  threshold: number;
  value: number;
  created_at: string;
};

export async function listAlarms(signal: AbortSignal): Promise<Alarm[]> {
  const response = await apiRequest('/alarms', { signal });
  const alarms: unknown = await response.json();
  if (!Array.isArray(alarms)) throw new Error('Liste d’alarmes invalide');
  return alarms;
}