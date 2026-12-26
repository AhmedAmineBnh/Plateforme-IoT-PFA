import { useEffect, useState } from 'react';
import { openTelemetryStream, readTelemetrySample } from '../api/telemetry';

const handshakeTimeoutMs = 5_000;
const initialRetryMs = 1_000;
const maxRetryMs = 15_000;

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

    let socket: WebSocket | undefined;
    let handshake: number | undefined;
    let retry: number | undefined;
    let retryMs = initialRetryMs;
    let stopped = false;

    function setStream(stream: StreamState) {
      setStatus((current) => current.deviceId === deviceId ? { ...current, stream } : current);
    }

    function connect(targetId: number) {
      let connection: WebSocket;
      try {
        connection = openTelemetryStream(targetId);
      } catch {
        setStream('unavailable');
        return;
      }
      socket = connection;
      handshake = window.setTimeout(() => {
        if (connection.readyState !== WebSocket.CONNECTING) return;
        setStream('reconnecting');
        connection.close();
      }, handshakeTimeoutMs);

      connection.addEventListener('open', () => {
        if (stopped) return;
        window.clearTimeout(handshake);
        retryMs = initialRetryMs;
        setStream('waiting');
      });

      connection.addEventListener('message', (event: MessageEvent<unknown>) => {
        if (stopped) return;
        const sample = readTelemetrySample(event.data);
        if (!sample || sample.deviceId !== targetId || (sample.value !== 0 && sample.value !== 1)) return;

        setStatus((current) => {
          if (current.deviceId !== targetId || current.commandKey !== sample.key ||
            (current.reading && sample.timestamp < current.reading.timestamp)) return current;
          return { ...current, stream: 'live', reading: { on: sample.value === 1, timestamp: sample.timestamp } };
        });
      });

      connection.addEventListener('close', () => {
        if (stopped) return;
        window.clearTimeout(handshake);
        setStream('reconnecting');
        retry = window.setTimeout(() => connect(targetId), retryMs);
        retryMs = Math.min(retryMs * 2, maxRetryMs);
      });
    }

    connect(deviceId);
    return () => {
      stopped = true;
      window.clearTimeout(handshake);
      window.clearTimeout(retry);
      if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
    };
  }, [deviceId]);

  return status;
}
