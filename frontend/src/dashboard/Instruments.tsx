import { useId } from 'react';
import { measurementRange } from './Gauge';
import { formatMeasurement } from './measurementFormat';

export type InstrumentKind = 'dial' | 'level' | 'battery' | 'signal';
type InstrumentProps = { value: number; unit: string; min?: number | null; max?: number | null };

const dialStart = -135;
const dialSweep = 270;
const ticks = Array.from({ length: 26 }, (_, index) => index);

function Dial({ value, unit, low, high, ratio }: { value: number; unit: string; low: number; high: number; ratio: number }) {
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <circle cx="100" cy="100" r="96" fill="#0f2347" />
      <circle cx="100" cy="100" r="88" fill="#16305f" />
      {ticks.map((index) => {
        const major = index % 5 === 0;
        const angle = dialStart + (index / 25) * dialSweep;
        return <line key={index} x1="100" x2="100" y1="18" y2={major ? 32 : 25} stroke={major ? '#fff' : '#8fa9d8'}
          strokeWidth={major ? 3 : 1.5} transform={`rotate(${angle} 100 100)`} />;
      })}
      {[0, 1, 2, 3, 4, 5].map((index) => {
        const angle = ((dialStart + (index / 5) * dialSweep - 90) * Math.PI) / 180;
        const label = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: high - low < 12 ? 1 : 0 });
        return <text key={index} x={100 + 55 * Math.cos(angle)} y={104 + 55 * Math.sin(angle)} textAnchor="middle"
          fontSize="12" fill="#dbe6fa">{label.format(low + (index / 5) * (high - low))}</text>;
      })}
      <g className="dial-needle" style={{ transform: `rotate(${dialStart + ratio * dialSweep}deg)` }}>
        <path d="M100 34 104 104h-8z" fill="#ff8a4c" />
      </g>
      <circle cx="100" cy="100" r="8" fill="#fff" />
      <text x="100" y="164" textAnchor="middle" fontSize="19" fontWeight="700" fill="#fff">{formatMeasurement(value, unit)}</text>
    </svg>
  );
}

function Tank({ ratio }: { ratio: number }) {
  const shapeId = useId();
  const top = 150 - ratio * 130;
  return (
    <svg viewBox="0 0 120 160" aria-hidden="true">
      <clipPath id={shapeId}><rect x="12" y="12" width="96" height="140" rx="18" /></clipPath>
      <rect x="12" y="12" width="96" height="140" rx="18" fill="var(--surface-soft)" />
      <g clipPath={`url(#${shapeId})`}>
        <rect x="12" y={top} width="96" height="150" fill="#2b84ea" />
        {ratio > 0 && <path d={`M12 ${top}q12-7 24 0t24 0 24 0 24 0v8H12z`} fill="#6bb2ff" />}
      </g>
      <rect x="12" y="12" width="96" height="140" rx="18" fill="none" stroke="#7d8eac" strokeWidth="4" />
      {[0.25, 0.5, 0.75].map((mark) => (
        <line key={mark} x1="92" x2="106" y1={150 - mark * 130} y2={150 - mark * 130} stroke="#33456a" strokeWidth="2" />
      ))}
    </svg>
  );
}

function batteryColor(ratio: number) {
  if (ratio < 0.2) return '#c92222';
  return ratio < 0.5 ? '#d98a00' : '#16915a';
}

function Battery({ ratio }: { ratio: number }) {
  return (
    <svg viewBox="0 0 180 90" aria-hidden="true">
      <rect x="4" y="8" width="156" height="74" rx="14" fill="var(--surface-soft)" stroke="#7d8eac" strokeWidth="5" />
      <rect x="164" y="32" width="12" height="26" rx="5" fill="#7d8eac" />
      <rect x="13" y="17" width={138 * ratio} height="56" rx="7" fill={batteryColor(ratio)} />
    </svg>
  );
}

function Signal({ ratio }: { ratio: number }) {
  const active = Math.max(ratio > 0 ? 1 : 0, Math.round(ratio * 5));
  return (
    <svg viewBox="0 0 150 90" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((bar) => (
        <rect key={bar} x={(bar - 1) * 30 + 4} y={86 - bar * 16} width="21" height={bar * 16} rx="5"
          fill={bar <= active ? batteryColor(ratio) : 'var(--line)'} />
      ))}
    </svg>
  );
}

function instrumentRange(kind: InstrumentKind, { value, min, max }: InstrumentProps) {
  // Une puissance radio est négative : -100 dBm est très faible, -50 dBm excellent.
  if (kind === 'signal' && value < 0) return { low: min ?? -100, high: max ?? -50 };
  return measurementRange(value, min, max);
}

export function Instrument({ kind, ...props }: InstrumentProps & { kind: InstrumentKind }) {
  const { value, unit } = props;
  const { low, high } = instrumentRange(kind, props);
  const ratio = Math.min(1, Math.max(0, (value - low) / (high - low)));
  const text = formatMeasurement(value, unit);

  return (
    <div className={`instrument instrument-${kind}`} role="meter" aria-label="Dernière mesure" aria-valuemin={low}
      aria-valuemax={high} aria-valuenow={Math.min(high, Math.max(low, value))} aria-valuetext={text}>
      {kind === 'dial' && <Dial value={value} unit={unit} low={low} high={high} ratio={ratio} />}
      {kind === 'level' && <Tank ratio={ratio} />}
      {kind === 'battery' && <Battery ratio={ratio} />}
      {kind === 'signal' && <Signal ratio={ratio} />}
      {kind !== 'dial' && <strong className="measurement-value">{text}</strong>}
    </div>
  );
}
