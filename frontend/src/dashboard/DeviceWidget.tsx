import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { readDevicePosition, type DeviceBinding, type DevicePosition } from '../api/devices';
import { dateTimeFormat } from './measurementFormat';
import type { MeasurementSource } from './measurementSources';

const DeviceMap = lazy(() => import('./DeviceMap'));
const refreshMs = 5_000;

export function PositionMap({ deviceId }: { deviceId: number }) {
  const [state, setState] = useState<{ result: DevicePosition | null; failed: boolean }>({ result: null, failed: false });

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    async function load() {
      try {
        const result = await readDevicePosition(deviceId, controller.signal);
        if (!controller.signal.aborted) setState({ result, failed: false });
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

  const { result, failed } = state;
  const points = useMemo(() => {
    if (!result?.position) return [];
    const { latitude, longitude, ts } = result.position;
    return [{
      id: deviceId, name: result.device_name, online: result.status === 'online', latitude, longitude,
      detail: ts ? `GPS du ${dateTimeFormat.format(new Date(ts))}` : 'Position fixe',
    }];
  }, [deviceId, result]);

  return (
    <>
      {failed && <p className="devices-error" role="alert">Impossible d’actualiser la position.</p>}
      {!result && !failed && <p role="status">Chargement de la position…</p>}
      {result && !result.position && (
        <p>Position inconnue. L’admin peut la saisir dans Équipements, ou l’appareil peut envoyer latitude et longitude.</p>
      )}
      {points.length > 0 && (
        <Suspense fallback={<p role="status">Chargement de la carte…</p>}>
          <DeviceMap points={points} label={`Position de ${points[0].name}`} />
        </Suspense>
      )}
    </>
  );
}

/** Widget qui ne demande qu'un équipement, sans clé de mesure. */
export function DeviceWidget({ sources, selection, disabled, onSelectionChange, children }: {
  sources: MeasurementSource[];
  selection: DeviceBinding;
  disabled: boolean;
  onSelectionChange: (selection: DeviceBinding) => void;
  children: (deviceId: number) => ReactNode;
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
      {source && children(source.id)}
    </>
  );
}
