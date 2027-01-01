import { useEffect, useState } from 'react';
import { listDeviceAlarms, type Alarm } from '../api/alarms';
import type { DeviceBinding } from '../api/devices';
import { AlarmStatus } from '../components/AlarmStatus';
import { dateTimeFormat } from './measurementFormat';
import type { MeasurementSource } from './measurementSources';

const refreshMs = 5_000;
type AlarmState = { deviceId: number; alarms: Alarm[] | null; failed: boolean };

export function AlarmList({ deviceId }: { deviceId: number }) {
  const [state, setState] = useState<AlarmState>({ deviceId, alarms: null, failed: false });
  if (state.deviceId !== deviceId) setState({ deviceId, alarms: null, failed: false });

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    async function load() {
      try {
        const alarms = await listDeviceAlarms(deviceId, controller.signal);
        if (!controller.signal.aborted) setState({ deviceId, alarms, failed: false });
      } catch {
        if (!controller.signal.aborted) setState((current) => ({ ...current, failed: true }));
      }
      if (!controller.signal.aborted) timer = window.setTimeout(() => void load(), refreshMs);
    }
    void load();
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [deviceId]);

  return (
    <>
      {state.failed && <p className="devices-error" role="alert">Impossible d’actualiser les alarmes.</p>}
      {state.alarms === null && !state.failed && <p role="status">Chargement des alarmes…</p>}
      {state.alarms?.length === 0 && <p>Aucune alarme pour cet équipement.</p>}
      {state.alarms && state.alarms.length > 0 && (
        <ul className="alarm-list">
          {state.alarms.map((alarm) => (
            <li key={alarm.id}>
              <AlarmStatus alarm={alarm} />
              <span>{alarm.data_key} {alarm.operator} {alarm.threshold} (valeur : {alarm.value})</span>
              <time dateTime={alarm.created_at}>{dateTimeFormat.format(new Date(alarm.created_at))}</time>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function AlarmWidget({ sources, selection, disabled, onSelectionChange }: {
  sources: MeasurementSource[];
  selection: DeviceBinding;
  disabled: boolean;
  onSelectionChange: (selection: DeviceBinding) => void;
}) {
  const source = sources.find(({ id }) => id === selection.device_id);
  if (sources.length === 0) return <p>Aucun équipement disponible.</p>;
  return (
    <>
      <label className="device-field">
        Équipement
        <select value={source?.id ?? ''} disabled={disabled} onChange={(event) => {
          const id = Number(event.target.value);
          onSelectionChange({ device_id: id || null, data_key: null });
        }}>
          <option value="">Choisir un équipement</option>
          {sources.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      {source && <AlarmList deviceId={source.id} />}
    </>
  );
}
