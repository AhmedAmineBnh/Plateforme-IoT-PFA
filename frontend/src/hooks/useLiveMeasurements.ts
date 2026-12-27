import { useEffect, useState } from 'react';
import { subscribeToDeviceTelemetry, type TelemetryConnection } from '../api/telemetry';

export type MeasurementReading = { timestamp: number; value: number };

type MeasurementState = {
  deviceId: number | null;
  dataKey: string | null;
  connection: TelemetryConnection;
  fresh: boolean;
  readings: MeasurementReading[];
};

export function useLiveMeasurements(deviceId: number | null, dataKey: string | null, limit: number) {
  const [state, setState] = useState<MeasurementState>({
    deviceId, dataKey, connection: 'connecting', fresh: false, readings: [],
  });

  if (state.deviceId !== deviceId || state.dataKey !== dataKey) {
    setState({
      deviceId, dataKey, connection: state.deviceId === deviceId ? state.connection : 'connecting',
      fresh: false, readings: [],
    });
  }

  useEffect(() => {
    if (deviceId === null) return;
    return subscribeToDeviceTelemetry(deviceId, {
      onConnection(connection) {
        setState((current) => current.deviceId === deviceId ? { ...current, connection, fresh: false } : current);
      },
      onSample(sample) {
        setState((current) => {
          if (current.deviceId !== sample.deviceId || current.dataKey !== sample.key) return current;
          const last = current.readings.at(-1);
          if (last && sample.timestamp < last.timestamp) return current;

          const reading = { timestamp: sample.timestamp, value: sample.value };
          const readings = last?.timestamp === reading.timestamp && last.value === reading.value
            ? current.readings
            : [...current.readings, reading].slice(-limit);
          return { ...current, fresh: true, readings };
        });
      },
    });
  }, [deviceId, limit]);

  return state;
}
