import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MeasurementReading } from '../hooks/useLiveMeasurements';
import { dateTimeFormat, formatMeasurement, timeFormat } from './measurementFormat';

const tickFormat = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumSignificantDigits: 4 });
const dateTickFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function MeasurementChart({ readings, unit }: { readings: MeasurementReading[]; unit: string }) {
  const first = readings[0];
  const last = readings.at(-1);
  const spansDays = first && last && new Date(first.timestamp).toDateString() !== new Date(last.timestamp).toDateString();

  return (
    <div className="measurement-chart">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={readings} margin={{ top: 8, right: 10, bottom: 0, left: 1 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="timestamp" type="number" scale="time" domain={['dataMin', 'dataMax']}
            tickFormatter={(timestamp: number) => (spansDays ? dateTickFormat : timeFormat).format(timestamp)} minTickGap={28} />
          <YAxis domain={['auto', 'auto']} width={47} tickCount={4}
            tickFormatter={(value: number) => tickFormat.format(value)} />
          <Tooltip labelFormatter={(label) => typeof label === 'number' ? dateTimeFormat.format(label) : ''}
            formatter={(value) => typeof value === 'number' ? formatMeasurement(value, unit) : ''}
            isAnimationActive={false} />
          <Line name="Mesure" dataKey="value" stroke="var(--accent)" strokeWidth={2}
            dot={{ r: readings.length < 12 ? 3 : 0, fill: 'var(--accent)' }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
