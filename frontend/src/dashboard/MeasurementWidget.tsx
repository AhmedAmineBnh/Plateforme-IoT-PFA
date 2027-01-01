import { lazy, Suspense } from 'react';
import type { DeviceBinding } from '../api/devices';
import type { TelemetryConnection } from '../api/telemetry';
import { useLiveMeasurements, type TelemetryTransport } from '../hooks/useLiveMeasurements';
import type { MeasurementSource } from './measurementSources';
import { dateTimeFormat, formatMeasurement } from './measurementFormat';
import { Gauge } from './Gauge';
import { Instrument, type InstrumentKind } from './Instruments';
import { MeasurementSourceFields } from './MeasurementSourceFields';

const MeasurementChart = lazy(() => import('./MeasurementChart'));

export type MeasurementKind = 'value' | 'gauge' | 'line' | 'bar' | 'history' | InstrumentKind;
const readingLimits: Record<MeasurementKind, number> = {
  value: 1, gauge: 1, dial: 1, level: 1, battery: 1, signal: 1, line: 60, bar: 24, history: 50,
};
const statusMessages: Record<TelemetryConnection, string> = {
  connecting: 'Connexion au flux de télémétrie…',
  connected: 'En attente d’une mesure…',
  reconnecting: 'Flux de télémétrie interrompu. Reconnexion en cours…',
  unavailable: 'Flux de télémétrie indisponible.',
};

export function MeasurementWidget({ kind, sources, selection, disabled, onSelectionChange }: {
  kind: MeasurementKind;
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
      <MeasurementPreview kind={kind} deviceId={source?.id ?? null} dataKey={dataKey} unit={measure?.unit}
        min={measure?.min} max={measure?.max} />
    </>
  );
}

export function MeasurementPreview({ kind, deviceId, dataKey, unit = '', min, max, transport = 'websocket' }: {
  kind: MeasurementKind;
  deviceId: number | null;
  dataKey: string | null;
  unit?: string;
  min?: number | null;
  max?: number | null;
  transport?: TelemetryTransport;
}) {
  const { connection, fresh, history, readings, retryHistory } = useLiveMeasurements(
    deviceId, dataKey, readingLimits[kind], false, transport,
  );
  const last = readings.at(-1);
  const status = !last && history === 'loading' ? 'Chargement des mesures enregistrées…' : statusMessages[connection];
  const showStreamStatus = !fresh && (!last || transport === 'websocket' || connection !== 'connected');

  if (dataKey === null) return null;

  return (
    <div className="measurement-preview">
      {last && (kind === 'gauge' || kind === 'dial' || kind === 'level' || kind === 'battery' || kind === 'signal') && (
        <>
          {kind === 'gauge'
            ? <Gauge value={last.value} unit={unit} min={min} max={max} />
            : <Instrument kind={kind} value={last.value} unit={unit} min={min} max={max} />}
          <time className="gauge-time" dateTime={last.ts}>{dateTimeFormat.format(last.timestamp)}</time>
        </>
      )}
      {last && kind === 'history' && (
        <table className="history-table">
          <thead><tr><th scope="col">Date</th><th scope="col">Valeur</th></tr></thead>
          <tbody>
            {[...readings].reverse().map((reading) => (
              <tr key={reading.id ?? reading.ts}>
                <td><time dateTime={reading.ts}>{dateTimeFormat.format(reading.timestamp)}</time></td>
                <td>{formatMeasurement(reading.value, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {last && kind === 'value' && (
        <div className="measurement-readout">
          <p>{fresh ? 'Dernière mesure' : 'Dernière mesure connue'}</p>
          <strong className="measurement-value">{formatMeasurement(last.value, unit)}</strong>
          <time dateTime={last.ts}>{dateTimeFormat.format(last.timestamp)}</time>
        </div>
      )}
      {last && (kind === 'line' || kind === 'bar') && (
        <figure className="measurement-figure" aria-label={kind === 'line' ? 'Courbe des mesures reçues' : 'Barres des mesures reçues'}>
          <figcaption>{unit ? `Mesures récentes (${unit})` : 'Mesures récentes'}</figcaption>
          <Suspense fallback={<p role="status">Chargement de la courbe…</p>}>
            <MeasurementChart kind={kind} readings={readings} unit={unit} />
          </Suspense>
        </figure>
      )}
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
