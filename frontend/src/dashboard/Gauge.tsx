import { formatMeasurement } from './measurementFormat';

const arc = 'M 20 100 A 80 80 0 0 1 180 100';

/** Plage du profil, sinon 0 à 100 élargie si la valeur en sort. */
export function measurementRange(value: number, min?: number | null, max?: number | null) {
  const low = min ?? Math.min(0, Math.floor(value));
  const high = max ?? Math.max(100, Math.ceil(value));
  return { low, high: high > low ? high : low + 1 };
}

export function Gauge({ value, unit, min, max }: {
  value: number; unit: string; min?: number | null; max?: number | null;
}) {
  const { low, high } = measurementRange(value, min, max);
  const filled = Math.min(1, Math.max(0, (value - low) / (high - low))) * 100;

  return (
    <div className="gauge" role="meter" aria-label="Dernière mesure" aria-valuemin={low} aria-valuemax={high}
      aria-valuenow={Math.min(high, Math.max(low, value))} aria-valuetext={formatMeasurement(value, unit)}>
      <svg viewBox="0 0 200 108" aria-hidden="true">
        <path d={arc} fill="none" stroke="var(--line)" strokeWidth="14" />
        <path d={arc} fill="none" stroke="var(--accent)" strokeWidth="14" pathLength="100"
          strokeDasharray={`${filled} 100`} />
      </svg>
      <strong className="measurement-value">{formatMeasurement(value, unit)}</strong>
      <div className="gauge-range" aria-hidden="true">
        <span>{formatMeasurement(low, '')}</span>
        <span>{formatMeasurement(high, '')}</span>
      </div>
    </div>
  );
}
