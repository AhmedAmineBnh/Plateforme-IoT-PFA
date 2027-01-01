import { useId, useState } from 'react';
import { sendDeviceCommand } from '../api/devices';
import { measurementRange } from '../dashboard/Gauge';
import { dateTimeFormat, formatMeasurement } from '../dashboard/measurementFormat';
import { useLiveMeasurements, type TelemetryTransport } from '../hooks/useLiveMeasurements';
import { commandErrorMessage } from './commandErrors';

type Result = { kind: 'sent' | 'error'; message: string };

/** À monter avec une `key` propre à la source : le réglage en cours ne doit pas changer d'équipement. */
export function SliderWidget({ deviceId, commandKey, unit = '', min, max, disabled = false, onSendingChange, transport }: {
  deviceId: number;
  commandKey: string;
  unit?: string;
  min?: number | null;
  max?: number | null;
  disabled?: boolean;
  onSendingChange?: (sending: boolean) => void;
  transport?: TelemetryTransport;
}) {
  const inputId = useId();
  const { readings } = useLiveMeasurements(deviceId, commandKey, 1, false, transport);
  const [draft, setDraft] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const last = readings.at(-1);
  const { low, high } = measurementRange(last?.value ?? min ?? 0, min, max);
  const value = draft ?? Math.min(high, Math.max(low, last?.value ?? low));
  const step = high - low <= 10 ? 0.1 : 1;

  async function send() {
    setSending(true);
    setResult(null);
    onSendingChange?.(true);
    try {
      await sendDeviceCommand(deviceId, commandKey, value);
      setResult({ kind: 'sent', message: `Consigne ${formatMeasurement(value, unit)} envoyée.` });
      setDraft(null);
    } catch (error) {
      setResult({ kind: 'error', message: commandErrorMessage(error) });
    } finally {
      setSending(false);
      onSendingChange?.(false);
    }
  }

  return (
    <div className="slider-widget">
      <p>
        {last
          ? `État renvoyé : ${formatMeasurement(last.value, unit)} (${dateTimeFormat.format(last.timestamp)})`
          : 'Aucun état renvoyé par l’actionneur.'}
      </p>
      <label htmlFor={inputId}>Consigne : <strong>{formatMeasurement(value, unit)}</strong></label>
      <input id={inputId} type="range" min={low} max={high} step={step} value={value} disabled={disabled || sending}
        aria-valuetext={formatMeasurement(value, unit)} onChange={(event) => {
          setDraft(Number(event.target.value));
          setResult(null);
        }} />
      <div className="gauge-range" aria-hidden="true">
        <span>{formatMeasurement(low, '')}</span>
        <span>{formatMeasurement(high, '')}</span>
      </div>
      <div className="devices-actions">
        <button type="button" className="devices-primary" disabled={disabled || sending || draft === null}
          onClick={() => void send()}>{sending ? 'Envoi…' : 'Appliquer'}</button>
      </div>
      {result && <p className={result.kind === 'error' ? 'devices-error' : 'devices-notice'}
        role={result.kind === 'error' ? 'alert' : 'status'}>{result.message}</p>}
    </div>
  );
}
