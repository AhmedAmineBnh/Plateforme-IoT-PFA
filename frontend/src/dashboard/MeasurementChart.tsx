import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MeasurementReading } from '../hooks/useLiveMeasurements';
import { dateTimeFormat, formatMeasurement, timeFormat } from './measurementFormat';

const tickFormat = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumSignificantDigits: 4 });
const dateTickFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function MeasurementChart({ kind, readings, unit }: {
  kind: 'line' | 'bar'; readings: MeasurementReading[]; unit: string;
}) {
  const first = readings[0];
  const last = readings.at(-1);
  const spansDays = first && last && new Date(first.timestamp).toDateString() !== new Date(last.timestamp).toDateString();
  const formatTick = (timestamp: number) => (spansDays ? dateTickFormat : timeFormat).format(timestamp);
  const tooltip = (
    <Tooltip labelFormatter={(label) => typeof label === 'number' ? dateTimeFormat.format(label) : ''}
      formatter={(value) => typeof value === 'number' ? formatMeasurement(value, unit) : ''}
      cursor={kind === 'bar' ? { fill: 'var(--accent-soft)' } : undefined} isAnimationActive={false} />
  );

  if (kind === 'bar') {
    return (
      <div className="measurement-chart">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart data={readings} margin={{ top: 8, right: 10, bottom: 0, left: 1 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="timestamp" tickFormatter={formatTick} minTickGap={28} />
            <YAxis width={47} tickCount={4} tickFormatter={(value: number) => tickFormat.format(value)} />
            {tooltip}
            <Bar name="Mesure" dataKey="value" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={28}
              isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className="measurement-chart">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={readings} margin={{ top: 8, right: 10, bottom: 0, left: 1 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="timestamp" type="number" scale="time" domain={['dataMin', 'dataMax']}
            tickFormatter={formatTick} minTickGap={28} />
          <YAxis domain={['auto', 'auto']} width={47} tickCount={4}
            tickFormatter={(value: number) => tickFormat.format(value)} />
          {tooltip}
          <Line name="Mesure" dataKey="value" stroke="var(--accent)" strokeWidth={2}
            dot={{ r: readings.length < 12 ? 3 : 0, fill: 'var(--accent)' }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
