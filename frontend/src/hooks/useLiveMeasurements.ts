import { useEffect, useState } from 'react';
import { readTelemetryHistory, subscribeToDeviceTelemetry, type TelemetryConnection, type TelemetrySample } from '../api/telemetry';

export type MeasurementReading = Pick<TelemetrySample, 'id' | 'timestamp' | 'ts' | 'value'>;
export type HistoryStatus = 'loading' | 'ready' | 'error';

type MeasurementState = {
  deviceId: number | null;
  dataKey: string | null;
  connection: TelemetryConnection;
  history: HistoryStatus;
  lastLive: MeasurementReading | null;
  readings: MeasurementReading[];
};

function sameReading(first: MeasurementReading, second: MeasurementReading): boolean {
  if (first.id !== undefined && second.id !== undefined) return first.id === second.id;
  return first.timestamp === second.timestamp && first.value === second.value;
}

function compareReadings(first: MeasurementReading, second: MeasurementReading) {
  const elapsed = first.timestamp - second.timestamp;
  if (elapsed !== 0) return elapsed;
  if (first.ts !== second.ts && first.ts.endsWith('+00:00') && second.ts.endsWith('+00:00')) {
    return first.ts < second.ts ? -1 : 1;
  }
  return (first.id ?? 0) - (second.id ?? 0);
}

function mergeReadings(current: MeasurementReading[], incoming: MeasurementReading[], limit: number) {
  const combined = [...current];
  for (const reading of incoming) {
    const index = combined.findIndex((existing) => sameReading(existing, reading));
    if (index === -1) combined.push(reading);
    else if (combined[index].id === undefined && reading.id !== undefined) combined[index] = reading;
  }
  return combined.sort(compareReadings).slice(-limit);
}

function isBinaryValue(value: number) {
  return value === 0 || value === 1;
}

export function useLiveMeasurements(
  deviceId: number | null, dataKey: string | null, limit: number, binaryOnly = false,
) {
  const [state, setState] = useState<MeasurementState>({
    deviceId, dataKey, connection: 'connecting', history: 'loading', lastLive: null, readings: [],
  });
  const [historyRequest, setHistoryRequest] = useState(0);

  if (state.deviceId !== deviceId || state.dataKey !== dataKey) {
    setState({
      deviceId, dataKey, connection: state.deviceId === deviceId ? state.connection : 'connecting',
      history: 'loading', lastLive: null, readings: [],
    });
  }

  useEffect(() => {
    if (deviceId === null) return;
    return subscribeToDeviceTelemetry(deviceId, {
      onConnection(connection) {
        setState((current) => current.deviceId === deviceId && current.connection !== connection
          ? { ...current, connection, lastLive: null }
          : current);
      },
      onSample(sample) {
        if (binaryOnly && !isBinaryValue(sample.value)) return;
        setState((current) => {
          if (current.deviceId !== sample.deviceId || current.dataKey !== sample.key) return current;

          const reading = { id: sample.id, timestamp: sample.timestamp, ts: sample.ts, value: sample.value };
          const lastLive = current.lastLive && compareReadings(current.lastLive, reading) > 0 ? current.lastLive : reading;
          return { ...current, lastLive, readings: mergeReadings(current.readings, [reading], limit) };
        });
      },
    });
  }, [deviceId, limit, binaryOnly]);

  useEffect(() => {
    // Subscribe before taking the snapshot so readings arriving during the fetch can be merged.
    if (deviceId === null || dataKey === null || state.connection === 'connecting') return;

    const controller = new AbortController();
    function updateForSource(update: (current: MeasurementState) => MeasurementState) {
      if (controller.signal.aborted) return;
      setState((current) => current.deviceId === deviceId && current.dataKey === dataKey ? update(current) : current);
    }

    updateForSource((current) => ({ ...current, history: 'loading' }));
    readTelemetryHistory(deviceId, dataKey, limit, controller.signal, binaryOnly).then((samples) => {
      const readings = samples.filter(({ value }) => !binaryOnly || isBinaryValue(value))
        .map(({ id, timestamp, ts, value }) => ({ id, timestamp, ts, value }));
      updateForSource((current) => ({
        ...current, history: 'ready', readings: mergeReadings(current.readings, readings, limit),
      }));
    }).catch(() => updateForSource((current) => ({ ...current, history: 'error' })));

    return () => controller.abort();
  }, [deviceId, dataKey, limit, binaryOnly, historyRequest, state.connection]);

  const last = state.readings.at(-1);
  const fresh = state.connection === 'connected' && Boolean(last && state.lastLive && sameReading(last, state.lastLive));

  return {
    connection: state.connection,
    history: state.history,
    readings: state.readings,
    fresh,
    retryHistory: () => setHistoryRequest((current) => current + 1),
  };
}
