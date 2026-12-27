import { getApiUrl } from './client';

type TelemetrySample = { deviceId: number; key: string; value: number; timestamp: number };
export type TelemetryConnection = 'connecting' | 'connected' | 'reconnecting' | 'unavailable';

type TelemetryObserver = {
  onConnection: (status: TelemetryConnection) => void;
  onSample: (sample: TelemetrySample) => void;
};

const handshakeTimeoutMs = 5_000;
const initialRetryMs = 1_000;
const maxRetryMs = 15_000;
const deviceStreams = new Map<number, ReturnType<typeof createDeviceStream>>();

function openTelemetryStream(deviceId: number): WebSocket {
  const url = new URL(getApiUrl('/ws/telemetry'), window.location.href);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('VITE_API_BASE_URL must use HTTP or HTTPS');
  }
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.searchParams.set('device_id', String(deviceId));
  return new WebSocket(url);
}

function readTelemetrySample(data: unknown): TelemetrySample | null {
  if (typeof data !== 'string') return null;

  try {
    const sample = JSON.parse(data) as Partial<Record<'device_id' | 'key' | 'value' | 'ts', unknown>> | null;
    if (typeof sample?.device_id !== 'number' || !Number.isInteger(sample.device_id) ||
      typeof sample.key !== 'string' || typeof sample.value !== 'number' || !Number.isFinite(sample.value) ||
      typeof sample.ts !== 'string') return null;

    const timestamp = Date.parse(sample.ts);
    if (!Number.isFinite(timestamp)) return null;

    return { deviceId: sample.device_id, key: sample.key, value: sample.value, timestamp };
  } catch {
    return null;
  }
}

function createDeviceStream(deviceId: number) {
  const observers = new Set<TelemetryObserver>();
  let status: TelemetryConnection = 'connecting';
  let socket: WebSocket | undefined;
  let handshake: number | undefined;
  let retry: number | undefined;
  let retryMs = initialRetryMs;

  function updateConnection(next: TelemetryConnection) {
    if (next === status) return;
    status = next;
    for (const observer of observers) observer.onConnection(next);
  }

  function connect() {
    let connection: WebSocket;
    try {
      connection = openTelemetryStream(deviceId);
    } catch {
      updateConnection('unavailable');
      return;
    }
    socket = connection;
    handshake = window.setTimeout(() => {
      if (connection.readyState !== WebSocket.CONNECTING) return;
      updateConnection('reconnecting');
      connection.close();
    }, handshakeTimeoutMs);

    connection.addEventListener('open', () => {
      if (socket !== connection) return;
      window.clearTimeout(handshake);
      retryMs = initialRetryMs;
      updateConnection('connected');
    });

    connection.addEventListener('message', (event: MessageEvent<unknown>) => {
      if (socket !== connection) return;
      const sample = readTelemetrySample(event.data);
      if (!sample || sample.deviceId !== deviceId) return;
      for (const observer of observers) observer.onSample(sample);
    });

    connection.addEventListener('close', () => {
      if (socket !== connection) return;
      socket = undefined;
      window.clearTimeout(handshake);
      updateConnection('reconnecting');
      retry = window.setTimeout(connect, retryMs);
      retryMs = Math.min(retryMs * 2, maxRetryMs);
    });
  }

  return {
    subscribe(observer: TelemetryObserver) {
      observers.add(observer);
      observer.onConnection(status);
      if (observers.size === 1) retry = window.setTimeout(connect, 0);

      return () => {
        if (!observers.delete(observer) || observers.size > 0) return;
        deviceStreams.delete(deviceId);
        window.clearTimeout(handshake);
        window.clearTimeout(retry);
        const connection = socket;
        socket = undefined;
        if (connection && connection.readyState < WebSocket.CLOSING) connection.close();
      };
    },
  };
}

export function subscribeToDeviceTelemetry(deviceId: number, observer: TelemetryObserver): () => void {
  let stream = deviceStreams.get(deviceId);
  if (!stream) {
    stream = createDeviceStream(deviceId);
    deviceStreams.set(deviceId, stream);
  }
  return stream.subscribe(observer);
}
