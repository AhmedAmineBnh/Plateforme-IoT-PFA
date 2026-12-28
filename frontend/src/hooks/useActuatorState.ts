import { useLiveMeasurements, type HistoryStatus, type TelemetryTransport } from './useLiveMeasurements';

type StreamState = 'connecting' | 'waiting' | 'live' | 'reconnecting' | 'unavailable';

export type ActuatorStatus = {
  stream: StreamState;
  reading: { on: boolean; timestamp: number } | null;
  history: HistoryStatus;
  retryHistory: () => void;
};

export function useActuatorState(deviceId: number | undefined, commandKey: string, transport?: TelemetryTransport): ActuatorStatus {
  const { connection, fresh, history, readings, retryHistory } = useLiveMeasurements(
    deviceId ?? null, commandKey || null, 1, true, transport,
  );
  const last = readings.at(-1);
  return {
    stream: connection === 'connected' ? (fresh ? 'live' : 'waiting') : connection,
    reading: last ? { on: last.value === 1, timestamp: last.timestamp } : null,
    history,
    retryHistory,
  };
}
