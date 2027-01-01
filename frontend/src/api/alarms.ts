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

export async function listAlarms(signal: AbortSignal): Promise<Alarm[]> {
  const response = await apiRequest('/alarms', { signal });
  const alarms: unknown = await response.json();
  if (!Array.isArray(alarms)) throw new Error('Liste d’alarmes invalide');
  return alarms;
}
