import type { Alarm } from './alarms';
import { apiRequest } from './client';
import type { Position } from './devices';

export type LatestMeasure = { key: string; value: number; unit: string; type: 'number' | 'boolean'; ts: string };

export type OverviewDevice = {
  id: number;
  name: string;
  profile_name: string;
  status: 'online' | 'offline';
  last_seen: string | null;
  last_measure_at: string | null;
  measures: LatestMeasure[];
  position: Position | null;
};

export type Overview = {
  devices: OverviewDevice[];
  active_alarm_count: number;
  active_alarms: Alarm[];
  measures_last_24h: number;
};

export async function readOverview(signal: AbortSignal): Promise<Overview> {
  const response = await apiRequest('/overview', { signal, cache: 'no-store' });
  const overview: unknown = await response.json();
  if (!overview || typeof overview !== 'object' || !('devices' in overview) || !Array.isArray(overview.devices)) {
    throw new Error('Vue d’ensemble invalide');
  }
  return overview as Overview;
}
