import { useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import { readTelemetryHistory, subscribeToDeviceTelemetry, type TelemetryConnection, type TelemetrySample } from '../api/telemetry';

export type MeasurementReading = Pick<TelemetrySample, 'id' | 'timestamp' | 'ts' | 'value'>;
export type HistoryStatus = 'loading' | 'ready' | 'error';
export type TelemetryTransport = 'websocket' | 'polling';

const viewerPollMs = 2_000;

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
  transport: TelemetryTransport = 'websocket',
) {
  const [state, setState] = useState<MeasurementState>({
    deviceId, dataKey, connection: 'connecting', history: 'loading', lastLive: null, readings: [],
  });
  const [historyRequest, setHistoryRequest] = useState(0);
  const useWebSocket = transport === 'websocket';
  const connectionForHistory = useWebSocket ? state.connection : 'connected';

  if (state.deviceId !== deviceId || state.dataKey !== dataKey) {
    setState({
      deviceId, dataKey, connection: state.deviceId === deviceId ? state.connection : 'connecting',
      history: 'loading', lastLive: null, readings: [],
    });
  }

  useEffect(() => {
    if (deviceId === null || !useWebSocket) return;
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
  }, [deviceId, limit, binaryOnly, useWebSocket]);

  useEffect(() => {
    // When streaming, subscribe before taking the snapshot so readings received during the fetch can be merged.
    if (deviceId === null || dataKey === null || connectionForHistory === 'connecting') return;

    const controller = new AbortController();
    let nextPoll: number | undefined;
    function updateForSource(update: (current: MeasurementState) => MeasurementState) {
      if (controller.signal.aborted) return;
      setState((current) => current.deviceId === deviceId && current.dataKey === dataKey ? update(current) : current);
    }

    updateForSource((current) => ({ ...current, history: 'loading' }));
    async function load(targetId: number, key: string) {
      let keepPolling = !useWebSocket;
      try {
        const samples = await readTelemetryHistory(targetId, key, limit, controller.signal, binaryOnly);
        const readings = samples.filter(({ value }) => !binaryOnly || isBinaryValue(value))
          .map(({ id, timestamp, ts, value }) => ({ id, timestamp, ts, value }));
        updateForSource((current) => {
          const latest = readings.at(-1);
          const previous = current.readings.at(-1);
          const isNew = latest && (!previous || compareReadings(latest, previous) > 0);
          const lastLive = !useWebSocket && current.connection === 'connected' && isNew ? latest : current.lastLive;

          return {
            ...current, history: 'ready', lastLive,
            connection: useWebSocket ? current.connection : 'connected',
            readings: mergeReadings(current.readings, readings, limit),
          };
        });
      } catch (error) {
        const status = error instanceof ApiError ? error.status : undefined;
        const accessLost = !useWebSocket && (status === 401 || status === 403 || status === 404);
        if (accessLost) keepPolling = false;
        updateForSource((current) => ({
          ...current, history: 'error',
          connection: useWebSocket ? current.connection : accessLost ? 'unavailable' : 'reconnecting',
          lastLive: useWebSocket ? current.lastLive : null,
          readings: accessLost ? [] : current.readings,
        }));
      } finally {
        // Schedule after completion so slow requests never overlap for the same widget.
        if (keepPolling && !controller.signal.aborted) {
          nextPoll = window.setTimeout(() => void load(targetId, key), viewerPollMs);
        }
      }
    }

    void load(deviceId, dataKey);
    return () => {
      controller.abort();
      window.clearTimeout(nextPoll);
    };
  }, [deviceId, dataKey, limit, binaryOnly, historyRequest, connectionForHistory, useWebSocket]);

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
