import { lazy, Suspense } from 'react';
import type { DeviceBinding } from '../api/devices';
import type { TelemetryConnection } from '../api/telemetry';
import { useLiveMeasurements } from '../hooks/useLiveMeasurements';
import type { MeasurementSource } from './measurementSources';
import { formatMeasurement, timeFormat } from './measurementFormat';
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
  const unit = measure?.unit ?? '';
  const { connection, fresh, readings } = useLiveMeasurements(source?.id ?? null, dataKey, kind === 'line' ? chartLimit : 1);
  const last = readings.at(-1);

  return (
    <>
      <MeasurementSourceFields sources={sources} selection={selection} disabled={disabled} onSelectionChange={onSelectionChange} />
      {dataKey !== null && (
        <div className="measurement-preview">
          {last && (kind === 'value' ? (
            <div className="measurement-readout">
              <p>{fresh ? 'Dernière mesure' : 'Dernière mesure connue'}</p>
              <strong className="measurement-value">{formatMeasurement(last.value, unit)}</strong>
              <time dateTime={new Date(last.timestamp).toISOString()}>{timeFormat.format(last.timestamp)}</time>
            </div>
          ) : (
            <figure className="measurement-figure" aria-label="Courbe des mesures reçues">
              <figcaption>{unit ? `Mesures reçues (${unit})` : 'Mesures reçues'}</figcaption>
              <Suspense fallback={<p role="status">Chargement de la courbe…</p>}>
                <MeasurementChart readings={readings} unit={unit} />
              </Suspense>
            </figure>
          ))}
          {!fresh && <p role="status">{statusMessages[connection]}</p>}
        </div>
      )}
    </>
  );
}
