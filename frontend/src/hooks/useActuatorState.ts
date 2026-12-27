import { useEffect, useState } from 'react';
import { subscribeToDeviceTelemetry } from '../api/telemetry';

type StreamState = 'connecting' | 'waiting' | 'live' | 'reconnecting' | 'unavailable';

export type ActuatorStatus = {
  stream: StreamState;
  reading: { on: boolean; timestamp: number } | null;
};

export function useActuatorState(deviceId: number | undefined, commandKey: string): ActuatorStatus {
  const [status, setStatus] = useState<ActuatorStatus & { deviceId: number | undefined; commandKey: string }>({
    deviceId,
    commandKey,
    stream: 'connecting',
    reading: null,
  });

  if (status.deviceId !== deviceId || status.commandKey !== commandKey) {
    const stream = status.deviceId !== deviceId ? 'connecting' : status.stream === 'live' ? 'waiting' : status.stream;
    setStatus({ deviceId, commandKey, stream, reading: null });
  }

  useEffect(() => {
    if (deviceId === undefined) return;
    return subscribeToDeviceTelemetry(deviceId, {
      onConnection(connection) {
        const stream = connection === 'connected' ? 'waiting' : connection;
        setStatus((current) => current.deviceId === deviceId ? { ...current, stream } : current);
      },
      onSample(sample) {
        if (sample.value !== 0 && sample.value !== 1) return;
        setStatus((current) => {
          if (current.deviceId !== sample.deviceId || current.commandKey !== sample.key ||
            (current.reading && sample.timestamp < current.reading.timestamp)) return current;
          return { ...current, stream: 'live', reading: { on: sample.value === 1, timestamp: sample.timestamp } };
        });
      },
    });
  }, [deviceId]);

  return status;
}
