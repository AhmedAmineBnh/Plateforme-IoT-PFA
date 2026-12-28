import { lazy, Suspense } from 'react';
import type { DeviceBinding } from '../api/devices';
import type { TelemetryConnection } from '../api/telemetry';
import { useLiveMeasurements, type TelemetryTransport } from '../hooks/useLiveMeasurements';
import type { MeasurementSource } from './measurementSources';
import { dateTimeFormat, formatMeasurement } from './measurementFormat';
import { MeasurementSourceFields } from './MeasurementSourceFields';

const MeasurementChart = lazy(() => import('./MeasurementChart'));
const chartLimit = 60;
const statusMessages: Record<TelemetryConnection, string> = {
  connecting: 'Connexion au flux de télémétrie…',
  connected: 'En attente d’une mesure…',
  reconnecting: 'Flux de télémétrie interrompu. Reconnexion en cours…',
  unavailable: 'Flux de télémétrie indisponible.',
};

export function MeasurementWidget({ kind, sources, selection, disabled, onSelectionChange }: {
  kind: 'line' | 'value';
  sources: MeasurementSource[];
  selection: DeviceBinding;
  disabled: boolean;
  onSelectionChange: (selection: DeviceBinding) => void;
}) {
  const source = sources.find(({ id }) => id === selection.device_id);
  const measure = source?.keys.find(({ key }) => key === selection.data_key);
  const dataKey = measure?.key ?? (source?.allowCustomKey ? selection.data_key : null);

  return (
    <>
      <MeasurementSourceFields sources={sources} selection={selection} disabled={disabled} onSelectionChange={onSelectionChange} />
      <MeasurementPreview kind={kind} deviceId={source?.id ?? null} dataKey={dataKey} unit={measure?.unit} />
    </>
  );
}

export function MeasurementPreview({ kind, deviceId, dataKey, unit = '', transport = 'websocket' }: {
  kind: 'line' | 'value';
  deviceId: number | null;
  dataKey: string | null;
  unit?: string;
  transport?: TelemetryTransport;
}) {
  const { connection, fresh, history, readings, retryHistory } = useLiveMeasurements(
    deviceId, dataKey, kind === 'line' ? chartLimit : 1, false, transport,
  );
  const last = readings.at(-1);
  const status = !last && history === 'loading' ? 'Chargement des mesures enregistrées…' : statusMessages[connection];
  const showStreamStatus = !fresh && (!last || transport === 'websocket' || connection !== 'connected');

  if (dataKey === null) return null;

  return (
    <div className="measurement-preview">
      {last && (kind === 'value' ? (
        <div className="measurement-readout">
          <p>{fresh ? 'Dernière mesure' : 'Dernière mesure connue'}</p>
          <strong className="measurement-value">{formatMeasurement(last.value, unit)}</strong>
          <time dateTime={last.ts}>{dateTimeFormat.format(last.timestamp)}</time>
        </div>
      ) : (
        <figure className="measurement-figure" aria-label="Courbe des mesures reçues">
          <figcaption>{unit ? `Mesures récentes (${unit})` : 'Mesures récentes'}</figcaption>
          <Suspense fallback={<p role="status">Chargement de la courbe…</p>}>
            <MeasurementChart readings={readings} unit={unit} />
          </Suspense>
        </figure>
      ))}
      {showStreamStatus && (transport === 'websocket' || history !== 'error') && <p role="status">{status}</p>}
      {history === 'error' && (
        <div className="devices-actions">
          <p className="devices-error" role="alert">
            {transport === 'polling' ? 'Impossible d’actualiser les mesures.' : 'Impossible de charger les mesures enregistrées.'}
          </p>
          <button type="button" className="devices-secondary" onClick={retryHistory}>Réessayer</button>
        </div>
      )}
    </div>
  );
}
