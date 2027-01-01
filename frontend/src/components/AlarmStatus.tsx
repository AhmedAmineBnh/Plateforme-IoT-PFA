import type { Alarm } from '../api/alarms';

export function AlarmStatus({ alarm }: { alarm: Alarm }) {
  return alarm.resolved_at === null
    ? <span className="device-status device-status-alarm">Active</span>
    : <span className="device-status">Résolue</span>;
}
